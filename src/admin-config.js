// UID аккаунта администратора (ADMIN_LOGIN) в Firebase Auth.
// Должен совпадать с UID в функции isAdminAccount() в firestore.rules —
// именно правила Firestore реально ограничивают доступ, эта константа нужна только для интерфейса.
export const ADMIN_UID = 'vUgjvlCwrmaiZyeJXGhdM8JNXdk2'

// Сервер, который отправляет код входа в Telegram и подтверждает его (папка admin-2fa-server).
export const ADMIN_2FA_URL = (import.meta.env.VITE_ADMIN_2FA_URL || 'https://nexus-admin-2fa.onrender.com').replace(/\/$/, '')

export const isAdminUser = (user) => user?.uid === ADMIN_UID
