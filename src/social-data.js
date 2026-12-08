import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { getPlayerDisplayName } from './player-data'

// ───── Приглашения ─────
// Ссылка вида /register?ref=UID. UID пригласившего сохраняется до входа,
// после входа новому игроку автоматически отправляется заявка в друзья к пригласившему.
export const INVITE_REF_KEY = 'nexus-ref'
export const getInviteLink = (uid) => `${window.location.origin}/register?ref=${encodeURIComponent(uid)}`

export function rememberInviteRef(search = window.location.search) {
  const ref = new URLSearchParams(search).get('ref')
  if (ref && /^[A-Za-z0-9]{10,64}$/.test(ref)) localStorage.setItem(INVITE_REF_KEY, ref)
}

export async function applyInviteRef(user) {
  const ref = localStorage.getItem(INVITE_REF_KEY)
  if (!ref) return null
  localStorage.removeItem(INVITE_REF_KEY)
  if (ref === user.uid) return null
  const inviter = await getDoc(doc(db, 'players', ref))
  if (!inviter.exists()) return null
  const data = inviter.data()
  try {
    await sendFriendRequest(user, { uid: ref, displayName: data.displayName, photoURL: data.photoURL })
  } catch {
    return null // уже друзья или заявка уже есть
  }
  return data.displayName || null
}

// ───── Друзья ─────
// Документ friendships/{uidA_uidB} (uid по алфавиту): from отправил заявку, to принимает.
const friendshipId = (a, b) => [a, b].sort().join('_')

export function sendFriendRequest(user, friend) {
  const members = [user.uid, friend.uid].sort()
  return setDoc(doc(db, 'friendships', friendshipId(user.uid, friend.uid)), {
    members,
    from: user.uid,
    to: friend.uid,
    fromName: getPlayerDisplayName(user).slice(0, 50),
    fromPhoto: user.photoURL || '',
    toName: String(friend.displayName || 'Игрок').slice(0, 50),
    toPhoto: friend.photoURL || '',
    status: 'pending',
    createdAt: serverTimestamp(),
  })
}

export const acceptFriendRequest = (id) => updateDoc(doc(db, 'friendships', id), { status: 'accepted' })
export const removeFriendship = (id) => deleteDoc(doc(db, 'friendships', id))

// Возвращает список связей с полями other* — данные второго игрока.
export function subscribeToFriendships(uid, onChange, onError) {
  return onSnapshot(query(collection(db, 'friendships'), where('members', 'array-contains', uid)), (snapshot) => {
    onChange(snapshot.docs.map((friendDoc) => {
      const data = friendDoc.data()
      const outgoing = data.from === uid
      return {
        id: friendDoc.id,
        status: data.status,
        outgoing,
        otherUid: outgoing ? data.to : data.from,
        otherName: outgoing ? data.toName : data.fromName,
        otherPhoto: outgoing ? data.toPhoto : data.fromPhoto,
      }
    }))
  }, onError)
}

// ───── Объявления администратора ─────
export function subscribeToLatestAnnouncement(onChange, onError) {
  return onSnapshot(query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(1)), (snapshot) => {
    const latest = snapshot.docs[0]
    onChange(latest ? { id: latest.id, ...latest.data() } : null)
  }, onError)
}
