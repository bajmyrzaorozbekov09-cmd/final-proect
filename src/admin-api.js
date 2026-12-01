import { httpsCallable } from 'firebase/functions'
import { functions } from './firebase'

const callAdminFunction = (name, data = {}) => httpsCallable(functions, name)(data)

export async function getAdminDashboard(pageToken) {
  const result = await callAdminFunction('adminGetDashboard', pageToken ? { pageToken } : {})
  return result.data
}

export async function updateAdminPlayer(data) {
  return callAdminFunction('adminUpdatePlayer', data)
}

export async function setAdminAccountDisabled(uid, disabled) {
  return callAdminFunction('adminSetAccountDisabled', { uid, disabled })
}

export async function saveAdminGameMode(mode) {
  return callAdminFunction('adminSaveGameMode', mode)
}
