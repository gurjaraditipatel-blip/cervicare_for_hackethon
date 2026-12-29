import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getRecordDownloadUrl, getSavedToken } from '../services/api';

function sanitizeFileName(name, fallbackId) {
  const cleaned = String(name || `medical-record-${fallbackId}.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || `medical-record-${fallbackId}.pdf`;
}

export async function downloadAuthenticatedRecord(recordId, fileName = null) {
  const token = await getSavedToken();
  if (!token) {
    throw new Error('Authentication required to access medical records.');
  }
  const url = getRecordDownloadUrl(recordId);

  if (Platform.OS === 'web') {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error(`Unable to access attached file (${res.status}).`);
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    window.open(blobUrl, '_blank');
    return blobUrl;
  }

  const safeName = sanitizeFileName(fileName, recordId);
  const destFile = new File(Paths.cache, `rec_${recordId}_${safeName}`);

  const downloaded = await File.downloadFileAsync(url, destFile, {
    headers: { Authorization: `Bearer ${token}` },
    idempotent: true,
  });

  try {
    if (await File.canPreview(downloaded)) {
      await File.preview(downloaded, { title: fileName || 'Medical Report' });
      return downloaded.uri;
    }
  } catch {
    // Fall back to system share/open sheet if inline preview is unavailable
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(downloaded.uri, {
      dialogTitle: fileName || 'Open Medical Report',
    });
    return downloaded.uri;
  }

  throw new Error('File downloaded to app cache, but no system viewer or share sheet is available.');
}
