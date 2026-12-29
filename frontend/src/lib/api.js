import axios from 'axios';
import { auth } from './firebase';
const baseURL = import.meta.env.VITE_API_URL || '/api';
export const api = axios.create({
    baseURL,
    timeout: 30000,
});
api.interceptors.request.use(async (config) => {
    const user = auth.currentUser;
    if (user) {
        const token = await user.getIdToken();
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});
export async function downloadBlobFromApi(url, fallbackFilename) {
    const response = await api.get(url, { responseType: 'blob' });
    const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = blobUrl;
    const disposition = response.headers['content-disposition'];
    let filename = fallbackFilename;
    if (disposition) {
        const match = disposition.match(/filename="?([^"]+)"?/);
        if (match?.[1])
            filename = match[1];
    }
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
}
