// Простейшая проверка ника на грубые слова (ru / ky / en). Остальное модерирует администратор по жалобам.
const BLOCKED = [
  'хуй', 'хуе', 'хуё', 'пизд', 'ебат', 'ебан', 'ёбан', 'еблан', 'бляд', 'блят', 'сука', 'мудак', 'гандон', 'пидор', 'пидар', 'шлюх', 'залуп',
  'сигейин', 'сигем', 'амыңды', 'амынды', 'жалап', 'көтөк', 'котак',
  'fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'whore', 'pussy', 'asshole',
]

const normalize = (value) => String(value || '')
  .toLocaleLowerCase()
  .replace(/[\s._\-*0-9]/g, '')
  .replace(/a/g, 'а').replace(/e/g, 'е').replace(/o/g, 'о').replace(/p/g, 'р').replace(/c/g, 'с').replace(/x/g, 'х').replace(/y/g, 'у')

const normalizeLatin = (value) => String(value || '').toLocaleLowerCase().replace(/[\s._\-*]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/\$/g, 's')

export function isNameAllowed(name) {
  const cyr = normalize(name)
  const lat = normalizeLatin(name)
  return !BLOCKED.some((word) => cyr.includes(normalize(word)) || lat.includes(word))
}
