function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className="content-page-header">
      <div>
        <span className="game-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children && <div className="page-header-actions">{children}</div>}
    </header>
  )
}

export default PageHeader
