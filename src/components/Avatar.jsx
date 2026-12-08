// Рамка вокруг аватара открывается с уровнем: 5 — бронза, 10 — серебро, 20 — золото.
const getAvatarFrame = (level) => (level >= 20 ? 'gold' : level >= 10 ? 'silver' : level >= 5 ? 'bronze' : '')

function Avatar({ color = 'violet', small = false, photoURL, name, level = 0 }) {
  const initials = name?.trim().slice(0, 2).toLocaleUpperCase()
  const frame = getAvatarFrame(level)

  return (
    <div className={`avatar ${color} ${small ? 'small' : ''} ${frame ? `frame frame-${frame}` : ''}`}>
      {photoURL
        ? <img className="avatar-photo" src={photoURL} alt={name || ''} loading="lazy" decoding="async" />
        : initials
          ? <span className="avatar-initials">{initials}</span>
          : <span />}
    </div>
  )
}

export default Avatar
