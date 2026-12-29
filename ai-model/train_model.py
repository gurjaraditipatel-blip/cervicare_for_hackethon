"""Real ML training & evaluation pipeline for CerviCare AI.

Dataset: UCI Machine Learning Repository - Cervical Cancer (Risk Factors)
Source: https://archive.ics.uci.edu/dataset/383/cervical+cancer+risk+factors
File: ai-model/data/risk_factors_cervical_cancer.csv

IMPORTANT CLINICAL LIMITATIONS:
1. This public dataset models risk factors associated with a positive `Biopsy`
   result in a Venezuelan hospital cohort (n=858). It does NOT contain
   vaginal bleeding, discharge, or pelvic pain symptoms.
2. Screening test outcomes (`Hinselmann`, `Schiller`, `Citology`) are excluded
   from input features to prevent data leakage in pre-screening risk support.
3. Columns with >90% missing values (`STDs: Time since first diagnosis`,
   `STDs: Time since last diagnosis`) are dropped.
4. Outputs are preliminary statistical risk-factor support for research/hackathon
   demonstration — NOT a medical diagnosis.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "risk_factors_cervical_cancer.csv"
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_VERSION = "uci-biopsy-rf-v1.0"

# Clean, patient-answerable features (no leaky Hinselmann/Schiller/Citology columns)
FEATURE_COLUMNS = [
    "Age",
    "Number of sexual partners",
    "First sexual intercourse",
    "Num of pregnancies",
    "Smokes",
    "Smokes (years)",
    "Hormonal Contraceptives",
    "Hormonal Contraceptives (years)",
    "IUD",
    "IUD (years)",
    "STDs",
    "STDs (number)",
    "STDs:HPV",
    "Dx:HPV",
    "Dx:CIN",
    "Dx:Cancer",
    "Dx",
]

FEATURE_LABELS = {
    "Age": "Age (years)",
    "Number of sexual partners": "Number of sexual partners",
    "First sexual intercourse": "Age at first sexual intercourse",
    "Num of pregnancies": "Number of pregnancies",
    "Smokes": "History of smoking",
    "Smokes (years)": "Years of smoking",
    "Hormonal Contraceptives": "Hormonal contraceptive use",
    "Hormonal Contraceptives (years)": "Years of hormonal contraceptive use",
    "IUD": "Intrauterine device (IUD) use",
    "IUD (years)": "Years of IUD use",
    "STDs": "History of STDs",
    "STDs (number)": "Number of prior STDs",
    "STDs:HPV": "Prior HPV STD record",
    "Dx:HPV": "Previous HPV diagnosis",
    "Dx:CIN": "Previous CIN diagnosis",
    "Dx:Cancer": "Previous cancer diagnosis",
    "Dx": "Any prior relevant diagnosis",
}

TARGET_COLUMN = "Biopsy"


def load_and_clean(csv_path: Path) -> tuple[pd.DataFrame, pd.Series, dict]:
    df = pd.read_csv(csv_path, na_values=["?", " ?"])
    raw_shape = list(df.shape)
    missing_raw = {
        col: int(df[col].isna().sum())
        for col in df.columns
        if df[col].isna().sum() > 0
    }

    # Drop exact duplicate rows if any
    dup_count = int(df.duplicated().sum())
    df_clean = df.drop_duplicates().copy()

    # Keep only rows with known target
    df_clean = df_clean.dropna(subset=[TARGET_COLUMN])
    y = df_clean[TARGET_COLUMN].astype(int)

    # Convert selected features strictly to numeric
    X = df_clean[FEATURE_COLUMNS].apply(pd.to_numeric, errors="coerce")

    data_summary = {
        "dataset_file": csv_path.name,
        "dataset_source": "UCI ML Repository - Cervical Cancer (Risk Factors), ID 383",
        "raw_shape": raw_shape,
        "duplicates_removed": dup_count,
        "clean_rows": int(len(df_clean)),
        "feature_count": len(FEATURE_COLUMNS),
        "target_column": TARGET_COLUMN,
        "target_distribution": {
            "negative_0": int((y == 0).sum()),
            "positive_1": int((y == 1).sum()),
            "positive_rate": round(float(y.mean()), 4),
        },
        "dropped_columns_reason": {
            "STDs: Time since first diagnosis": ">90% missing (787/858)",
            "STDs: Time since last diagnosis": ">90% missing (787/858)",
            "Hinselmann, Schiller, Citology": "Clinical test outcomes excluded to prevent data leakage",
            "Rare STD subtype columns": "Reduced to summary STD/HPV/Dx fields for patient-friendly screening input",
        },
        "missing_values_in_selected_features": {
            col: int(X[col].isna().sum()) for col in FEATURE_COLUMNS
        },
        "missing_values_total_raw_columns": len(missing_raw),
    }
    return X, y, data_summary


def evaluate_model(name: str, pipe: Pipeline, X_train, y_train, X_test, y_test, cv) -> dict:
    cv_auc = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="roc_auc")
    cv_f1 = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="f1")

    pipe.fit(X_train, y_train)
    y_pred = pipe.predict(X_test)
    y_proba = pipe.predict_proba(X_test)[:, 1]

    cm = confusion_matrix(y_test, y_pred).tolist()
    return {
        "model_name": name,
        "cv_roc_auc_mean": round(float(cv_auc.mean()), 4),
        "cv_roc_auc_std": round(float(cv_auc.std()), 4),
        "cv_f1_mean": round(float(cv_f1.mean()), 4),
        "test_accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "test_precision": round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
        "test_recall": round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
        "test_f1": round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
        "test_roc_auc": round(float(roc_auc_score(y_test, y_proba)), 4),
        "confusion_matrix": cm,
    }


def main():
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at {DATA_PATH}")

    X, y, data_summary = load_and_clean(DATA_PATH)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=42
    )

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    candidates = {
        "logistic_regression_balanced": Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
            ("clf", LogisticRegression(
                class_weight="balanced",
                max_iter=1000,
                C=0.5,
                random_state=42,
            )),
        ]),
        "random_forest_balanced": Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("clf", RandomForestClassifier(
                n_estimators=300,
                max_depth=5,
                min_samples_leaf=5,
                class_weight="balanced",
                random_state=42,
                n_jobs=1,
            )),
        ]),
        "gradient_boosting": Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("clf", GradientBoostingClassifier(
                n_estimators=120,
                learning_rate=0.05,
                max_depth=3,
                random_state=42,
            )),
        ]),
    }

    results = {}
    fitted_pipes = {}
    for name, pipe in candidates.items():
        res = evaluate_model(name, pipe, X_train, y_train, X_test, y_test, cv)
        results[name] = res
        fitted_pipes[name] = pipe
        print(
            f"[{name}] CV ROC-AUC={res['cv_roc_auc_mean']:.4f} ± {res['cv_roc_auc_std']:.4f} | "
            f"Test AUC={res['test_roc_auc']:.4f} | Acc={res['test_accuracy']:.4f} | "
            f"Prec={res['test_precision']:.4f} | Rec={res['test_recall']:.4f} | F1={res['test_f1']:.4f} | CM={res['confusion_matrix']}"
        )

    # Select best model by 5-fold CV ROC-AUC (principled selection on train set only)
    best_name = max(results, key=lambda k: results[k]["cv_roc_auc_mean"])
    best_pipe = fitted_pipes[best_name]
    print(f"\nSelected best model (by 5-fold CV ROC-AUC): {best_name}")

    # Persist fitted pipeline + background sample for SHAP explainer
    imputer = best_pipe.named_steps["imputer"]
    X_train_imp = pd.DataFrame(
        imputer.transform(X_train), columns=FEATURE_COLUMNS
    )
    feature_medians = {
        col: round(float(X_train_imp[col].median()), 4) for col in FEATURE_COLUMNS
    }
    background_sample = X_train_imp.sample(
        n=min(100, len(X_train_imp)), random_state=42
    )

    model_bundle = {
        "pipeline": best_pipe,
        "model_name": best_name,
        "model_version": MODEL_VERSION,
        "feature_columns": FEATURE_COLUMNS,
        "feature_labels": FEATURE_LABELS,
        "feature_medians": feature_medians,
        "background_data": background_sample,
        "target_column": TARGET_COLUMN,
        "has_scaler": "scaler" in best_pipe.named_steps,
    }
    artifact_path = MODELS_DIR / "cervicare_risk_model.joblib"
    joblib.dump(model_bundle, artifact_path)

    # Compute global SHAP feature importances if possible
    global_importance = []
    try:
        import shap
        clf = best_pipe.named_steps["clf"]
        X_bg_proc = (
            best_pipe.named_steps["scaler"].transform(background_sample)
            if "scaler" in best_pipe.named_steps
            else background_sample.values
        )
        if best_name == "logistic_regression_balanced":
            explainer = shap.LinearExplainer(clf, X_bg_proc)
            sv = explainer.shap_values(X_bg_proc)
        else:
            explainer = shap.TreeExplainer(clf)
            sv_raw = explainer.shap_values(X_bg_proc)
            if isinstance(sv_raw, list):
                sv = sv_raw[1]
            elif getattr(sv_raw, "ndim", 2) == 3:
                sv = sv_raw[:, :, 1]
            else:
                sv = sv_raw
        mean_abs = np.abs(sv).mean(axis=0)
        global_importance = sorted(
            [
                {
                    "feature": col,
                    "label": FEATURE_LABELS[col],
                    "mean_abs_shap": round(float(val), 5),
                }
                for col, val in zip(FEATURE_COLUMNS, mean_abs)
            ],
            key=lambda x: x["mean_abs_shap"],
            reverse=True,
        )
    except Exception as exc:
        print("SHAP global importance warning:", exc)

    metrics_payload = {
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "selected_model": best_name,
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "data_summary": data_summary,
        "model_comparison": results,
        "feature_columns": FEATURE_COLUMNS,
        "feature_labels": FEATURE_LABELS,
        "feature_medians": feature_medians,
        "global_shap_importance": global_importance,
        "limitations": [
            "Model trained on public UCI Cervical Cancer (Risk Factors) dataset (n=858, 6.4% positive biopsy).",
            "Does not include patient-reported symptoms (bleeding, discharge, pelvic pain).",
            "Moderate predictive discrimination reflects limited questionnaire features without cytology/HPV lab tests.",
            "Accuracy alone is misleading under class imbalance; evaluate using ROC-AUC, recall, and clinical guidance.",
            "For screening-support education and hackathon demonstration only; NOT a medical diagnosis.",
        ],
    }

    metrics_path = MODELS_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")
    print(f"Saved model bundle to {artifact_path}")
    print(f"Saved metrics report to {metrics_path}")
    if global_importance:
        print("\nTop 5 Global SHAP Features:")
        for item in global_importance[:5]:
            print(f"  - {item['label']}: {item['mean_abs_shap']}")


if __name__ == "__main__":
    main()
