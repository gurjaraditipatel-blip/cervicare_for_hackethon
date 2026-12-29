"""Real ML inference & SHAP explainability service.

Loads the persisted Scikit-learn pipeline trained on the UCI Cervical Cancer
(Risk Factors) dataset. Computes real probability estimates and per-feature
SHAP contributions explaining what increased or decreased the statistical risk
score relative to the training baseline.
"""
from __future__ import annotations

import json
from typing import Any

import joblib
import numpy as np
import pandas as pd

from ..config import MODEL_ARTIFACTS_DIR

MODEL_PATH = MODEL_ARTIFACTS_DIR / "cervicare_risk_model.joblib"
METRICS_PATH = MODEL_ARTIFACTS_DIR / "metrics.json"

_bundle: dict[str, Any] | None = None
_explainer: Any | None = None


def _load_bundle() -> dict[str, Any]:
    global _bundle, _explainer
    if _bundle is not None:
        return _bundle
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            "Trained ML model artifact not found. Run ai-model/train_model.py first."
        )
    _bundle = joblib.load(MODEL_PATH)
    _explainer = None
    return _bundle


def _get_explainer(bundle: dict[str, Any]):
    global _explainer
    if _explainer is not None:
        return _explainer
    import shap

    pipe = bundle["pipeline"]
    clf = pipe.named_steps["clf"]
    bg = bundle["background_data"]
    if bundle.get("has_scaler"):
        X_bg = pipe.named_steps["scaler"].transform(bg)
    else:
        X_bg = bg.values

    if bundle["model_name"] == "logistic_regression_balanced":
        _explainer = shap.LinearExplainer(clf, X_bg)
    else:
        _explainer = shap.TreeExplainer(clf)
    return _explainer


def get_model_metrics() -> dict[str, Any]:
    if not METRICS_PATH.exists():
        raise FileNotFoundError("Model metrics file not found.")
    return json.loads(METRICS_PATH.read_text(encoding="utf-8"))


def predict_with_shap(feature_values: dict[str, float | None]) -> dict[str, Any]:
    bundle = _load_bundle()
    pipe = bundle["pipeline"]
    feature_cols: list[str] = bundle["feature_columns"]
    feature_labels: dict[str, str] = bundle["feature_labels"]
    medians: dict[str, float] = bundle["feature_medians"]

    row_dict = {}
    imputed_features = []
    for col in feature_cols:
        val = feature_values.get(col)
        if val is None:
            row_dict[col] = np.nan
            imputed_features.append(feature_labels.get(col, col))
        else:
            row_dict[col] = float(val)

    X_df = pd.DataFrame([row_dict], columns=feature_cols)
    proba = float(pipe.predict_proba(X_df)[0, 1])
    pred_class = int(pipe.predict(X_df)[0])

    # Evidence-based screening guidance bands (NOT diagnosis)
    if proba >= 0.55:
        risk_level = "Elevated Statistical Risk"
        guidance = (
            "Your risk-factor profile is statistically higher than the baseline cohort "
            "in the UCI research dataset. This is NOT a diagnosis, but a timely Pap smear / "
            "HPV screening consultation with a qualified gynecologist is strongly recommended."
        )
    elif proba >= 0.30:
        risk_level = "Moderate Statistical Risk"
        guidance = (
            "Your risk-factor profile shows moderate statistical association in the public "
            "research model. This is NOT a diagnosis. Discuss routine cervical screening "
            "(Pap smear / HPV testing) with a qualified gynecologist."
        )
    else:
        risk_level = "Lower Statistical Risk"
        guidance = (
            "Your risk-factor profile shows lower statistical risk in the public research "
            "model. A lower score does NOT rule out cervical disease. Continue routine "
            "screening and consult a gynecologist if you notice any symptoms."
        )

    # Compute exact SHAP values for this patient input
    explanations = []
    base_value = None
    try:
        explainer = _get_explainer(bundle)
        X_imp = pipe.named_steps["imputer"].transform(X_df)
        X_proc = (
            pipe.named_steps["scaler"].transform(X_imp)
            if bundle.get("has_scaler")
            else X_imp
        )
        sv_raw = explainer.shap_values(X_proc)
        if isinstance(sv_raw, list):
            sv_vec = np.asarray(sv_raw[1]).reshape(-1)
        elif getattr(sv_raw, "ndim", 2) == 3:
            sv_vec = np.asarray(sv_raw[0, :, 1]).reshape(-1)
        else:
            sv_vec = np.asarray(sv_raw[0]).reshape(-1)

        ev = explainer.expected_value
        if isinstance(ev, (list, np.ndarray)):
            ev_arr = np.asarray(ev).reshape(-1)
            base_value = round(float(ev_arr[1] if len(ev_arr) > 1 else ev_arr[0]), 4)
        else:
            base_value = round(float(ev), 4)

        for col, contrib, actual_imp in zip(feature_cols, sv_vec, X_imp[0]):
            raw_val = feature_values.get(col)
            direction = "increases_risk" if contrib > 0.0005 else ("decreases_risk" if contrib < -0.0005 else "neutral")
            explanations.append({
                "feature": col,
                "label": feature_labels.get(col, col),
                "input_value": None if raw_val is None else round(float(raw_val), 2),
                "value_used": round(float(actual_imp), 2),
                "was_imputed": raw_val is None,
                "shap_value": round(float(contrib), 5),
                "impact": direction,
                "summary": (
                    f"{feature_labels.get(col, col)} "
                    f"({'not provided — median ' + str(medians.get(col)) + ' used' if raw_val is None else str(round(float(raw_val), 2))}) "
                    f"{'slightly increased' if direction == 'increases_risk' else ('slightly decreased' if direction == 'decreases_risk' else 'had minimal effect on')} "
                    f"the model score."
                ),
            })

        explanations.sort(key=lambda x: abs(x["shap_value"]), reverse=True)
    except Exception as exc:
        explanations = [
            {
                "feature": "shap_status",
                "label": "SHAP Explanation Unavailable",
                "input_value": None,
                "value_used": None,
                "was_imputed": False,
                "shap_value": 0.0,
                "impact": "neutral",
                "summary": f"Could not compute SHAP breakdown: {exc}",
            }
        ]

    return {
        "model_version": bundle["model_version"],
        "selected_model": bundle["model_name"],
        "target": bundle["target_column"],
        "predicted_class": pred_class,
        "risk_probability": round(proba, 4),
        "risk_percentage": round(proba * 100, 1),
        "risk_level": risk_level,
        "guidance": guidance,
        "shap_base_value": base_value,
        "shap_explanation": explanations[:8],
        "full_shap_explanation": explanations,
        "imputed_features_count": len(imputed_features),
        "disclaimer": (
            "ML output is derived from the public UCI Cervical Cancer (Risk Factors) research dataset "
            "(Biopsy target, n=858) and is NOT a medical diagnosis or replacement for Pap smear/HPV testing. "
            "Symptom-based guidance is maintained separately because this dataset does not record symptoms."
        ),
    }
