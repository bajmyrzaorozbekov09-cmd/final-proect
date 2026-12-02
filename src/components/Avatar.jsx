function Avatar({ color = 'violet', small = false, photoURL, name }) {
  const initials = name?.trim().slice(0, 2).toLocaleUpperCase()

  return (
    <div className={`avatar ${color} ${small ? 'small' : ''}`}>
      {photoURL
        ? <img className="avatar-photo" src={photoURL} alt={name || ''} loading="lazy" decoding="async" />
        : initials
          ? <span className="avatar-initials">{initials}</span>
          : <span />}
    </div>
  )
}

export default Avatar
