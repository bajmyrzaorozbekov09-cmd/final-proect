import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { getPlayerDisplayName } from './player-data'

// ───── Жалобы ─────
export const REPORT_REASONS = ['Оскорбительный ник', 'Нечестная игра', 'Спам', 'Другое']

export function sendReport(user, target, reason, comment) {
  return setDoc(doc(db, 'reports', `${user.uid}_${target.uid}`), {
    from: user.uid,
    fromName: getPlayerDisplayName(user).slice(0, 50),
    target: target.uid,
    targetName: String(target.displayName || '').slice(0, 50),
    reason,
    comment: String(comment || '').trim().slice(0, 300),
    createdAt: serverTimestamp(),
  })
}
