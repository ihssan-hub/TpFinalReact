import { useEffect, useState } from 'react'
import './App.css'

const API_URL = 'http://localhost:5000/api/auth'
const MAX_PHOTO_SIZE = 1024 * 1024

const paths = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  tasks: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  camera: <><path d="M14 4h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" /><circle cx="12" cy="13" r="3" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" /></>,
  trash: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /><path d="M10 11v5M14 11v5" /></>,
}

function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}

function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback
}

function getOAuthErrorMessage() {
  const params = new URLSearchParams(window.location.search)
  const error = params.get('oauth_error')
  const provider = params.get('provider')
  const providerName = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram' }[provider] || 'ce fournisseur'
  if (error === 'provider_not_configured') return `La connexion ${providerName} n’est pas encore configurée côté serveur.`
  if (error === 'provider_denied') return `La connexion ${providerName} a été annulée.`
  if (error) return `La connexion ${providerName} a échoué. Veuillez réessayer.`
  return ''
}

function Login({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [photo, setPhoto] = useState('')
  const [message, setMessage] = useState(getOAuthErrorMessage)
  const [loading, setLoading] = useState(false)

  function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setMessage('Choisissez un fichier image valide.')
      return
    }
    if (file.size > MAX_PHOTO_SIZE) {
      setMessage('La photo doit faire moins de 1 Mo.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhoto(reader.result)
        setMessage('')
      }
    }
    reader.onerror = () => setMessage('Impossible de lire cette image. Essayez un autre fichier.')
    reader.readAsDataURL(file)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setMessage('')

    try {
      if (mode === 'register') {
        const registerResponse = await fetch(`${API_URL}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: email.trim(), password }),
        })
        const registerData = await registerResponse.json()
        if (!registerResponse.ok) {
          throw new Error(registerData.message || 'Impossible de créer le compte.')
        }
      }

      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: email.trim(), password }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.message || 'Adresse e-mail ou mot de passe incorrect.')
      }
      if (!data.token) {
        throw new Error('Le serveur n’a pas retourné de jeton de connexion.')
      }

      onLogin({
        token: data.token,
        email: data.user?.username || email.trim(),
        photo,
      })
    } catch (error) {
      setMessage(getErrorMessage(error, 'La connexion a échoué. Vérifiez le serveur et réessayez.'))
    } finally {
      setLoading(false)
    }
  }

  function handleSocialLogin(provider) {
    window.location.assign(`${API_URL}/oauth/${provider}`)
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-intro">
          <div className="auth-brand"><span className="brand-symbol"><Icon name="check" size={18} /></span>todoly</div>
          <p className="auth-kicker">VOTRE ESPACE, À VOTRE RYTHME</p>
          <h1>{mode === 'login' ? 'Ravi de vous revoir.' : 'Créez votre espace.'}</h1>
          <p className="auth-description">
            Retrouvez vos idées, vos projets et vos petites victoires au même endroit.
          </p>
          <div className="auth-illustration" aria-hidden="true">
            <div className="illustration-sheet">
              <span className="illustration-heading" />
              <span className="illustration-line"><i><Icon name="check" size={11} /></i><b /></span>
              <span className="illustration-line"><i /><b /></span>
              <span className="illustration-line"><i /><b /></span>
              <span className="illustration-sticker">✳</span>
            </div>
          </div>
          <p className="auth-footnote">Une chose à la fois. Vous y arriverez.</p>
        </div>

        <div className="auth-form-wrap">
          <div className="auth-form-heading">
            <p className="auth-kicker">{mode === 'login' ? 'CONNEXION' : 'INSCRIPTION'}</p>
            <h2>{mode === 'login' ? 'Connectez-vous' : 'Créer un compte'}</h2>
            <p>{mode === 'login' ? 'Entrez vos identifiants pour continuer.' : 'Quelques informations pour commencer.'}</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-label" htmlFor="email">Adresse e-mail</label>
            <input
              className="auth-input"
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="vous@gmail.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

            <label className="auth-label" htmlFor="password">Mot de passe</label>
            <input
              className="auth-input"
              id="password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              minLength={mode === 'register' ? 6 : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            {mode === 'register' && <p className="auth-field-hint">6 caractères minimum.</p>}

            <div className="auth-label-row">
              <span className="auth-label">Photo de profil</span>
              <span className="optional-label">Facultatif</span>
            </div>
            <label className="auth-photo-upload" htmlFor="auth-photo">
              <span className="photo-upload-avatar">
                {photo ? <img src={photo} alt="Aperçu de votre photo de profil" /> : <Icon name="camera" size={18} />}
              </span>
              <span className="photo-upload-copy">
                <strong>{photo ? 'Photo sélectionnée' : 'Ajouter une photo'}</strong>
                <span>JPG ou PNG · 1 Mo maximum</span>
              </span>
              <span className="photo-upload-action">Parcourir</span>
              <input id="auth-photo" type="file" accept="image/*" onChange={handlePhotoChange} />
            </label>

            <p className="auth-security-note">Connectez-vous avec votre compte ou choisissez un réseau social ci-dessous.</p>

            {message && <p className="form-message" role="alert">{message}</p>}

            <button className="auth-submit" type="submit" disabled={loading}>
              {loading ? 'Veuillez patienter…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
              {!loading && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="social-login" aria-label="Connexion avec un réseau social">
            <div className="social-divider"><span>ou continuer avec</span></div>
            <div className="social-buttons">
              <button type="button" className="social-button" onClick={() => handleSocialLogin('google')}>
                <span className="social-mark google-mark" aria-hidden="true">G</span>Google
              </button>
              <button type="button" className="social-button" onClick={() => handleSocialLogin('facebook')}>
                <span className="social-mark facebook-mark" aria-hidden="true">f</span>Facebook
              </button>
              <button type="button" className="social-button" onClick={() => handleSocialLogin('instagram')}>
                <span className="social-mark instagram-mark" aria-hidden="true">◎</span>Instagram
              </button>
            </div>
          </div>

          <p className="auth-switch">
            {mode === 'login' ? 'Vous n’avez pas encore de compte ?' : 'Vous avez déjà un compte ?'}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login')
                setMessage('')
              }}
            >
              {mode === 'login' ? 'Créer un compte' : 'Se connecter'}
            </button>
          </p>
        </div>
      </section>
    </main>
  )
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token') || '')
  const [email, setEmail] = useState(() => localStorage.getItem('userEmail') || '')
  const [userName, setUserName] = useState(() => localStorage.getItem('userName') || '')
  const [authProvider, setAuthProvider] = useState(() => localStorage.getItem('authProvider') || 'email')
  const [photo, setPhoto] = useState(() => localStorage.getItem('profilePhoto') || '')
  const [page, setPage] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [tasks, setTasks] = useState([])
  const [taskTitle, setTaskTitle] = useState('')
  const [taskMessage, setTaskMessage] = useState('')
  const [tasksLoading, setTasksLoading] = useState(() => Boolean(localStorage.getItem('token')))
  const [profileMessage, setProfileMessage] = useState('')

  useEffect(() => {
    const oauthValues = new URLSearchParams(window.location.hash.slice(1))
    const oauthToken = oauthValues.get('token')
    if (!oauthToken) return

    handleLogin({
      token: oauthToken,
      email: oauthValues.get('email') || '',
      name: oauthValues.get('name') || '',
      photo: oauthValues.get('photo') || '',
      provider: oauthValues.get('provider') || 'email',
    })
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  }, [])

  useEffect(() => {
    if (!token) return undefined

    const controller = new AbortController()
    fetch(`${API_URL}/tasks`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.message || 'Impossible de charger vos tâches.')
        setTasks(Array.isArray(data) ? data : [])
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setTaskMessage(getErrorMessage(error, 'Impossible de contacter le serveur.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setTasksLoading(false)
      })

    return () => controller.abort()
  }, [token])

  function handleLogin(user) {
    localStorage.setItem('token', user.token)
    localStorage.setItem('userEmail', user.email || '')
    localStorage.setItem('userName', user.name || '')
    localStorage.setItem('authProvider', user.provider || 'email')
    if (user.photo) localStorage.setItem('profilePhoto', user.photo)
    setToken(user.token)
    setEmail(user.email || '')
    setUserName(user.name || '')
    setAuthProvider(user.provider || 'email')
    setPhoto(user.photo || localStorage.getItem('profilePhoto') || '')
    setPage('home')
    setTaskMessage('')
    setTasksLoading(true)
  }

  function handleLogout() {
    localStorage.removeItem('token')
    localStorage.removeItem('userEmail')
    localStorage.removeItem('userName')
    localStorage.removeItem('authProvider')
    localStorage.removeItem('profilePhoto')
    setToken('')
    setEmail('')
    setUserName('')
    setAuthProvider('email')
    setPhoto('')
    setTasks([])
    setTasksLoading(false)
    setMenuOpen(false)
    setPage('home')
  }

  function handleProfilePhoto(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setProfileMessage('Choisissez un fichier image valide.')
      return
    }
    if (file.size > MAX_PHOTO_SIZE) {
      setProfileMessage('La photo doit faire moins de 1 Mo.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      try {
        localStorage.setItem('profilePhoto', reader.result)
        setPhoto(reader.result)
        setProfileMessage('Photo de profil mise à jour.')
      } catch {
        setProfileMessage('Impossible d’enregistrer cette photo. Choisissez une image plus petite.')
      }
    }
    reader.onerror = () => setProfileMessage('Impossible de lire cette image. Essayez un autre fichier.')
    reader.readAsDataURL(file)
  }

  async function handleAddTask(event) {
    event.preventDefault()
    setTaskMessage('')
    try {
      const response = await fetch(`${API_URL}/tasks`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title: taskTitle.trim() }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Impossible d’ajouter cette tâche.')
      setTasks((currentTasks) => [...currentTasks, data])
      setTaskTitle('')
      setTaskMessage('Tâche ajoutée à votre liste.')
      setPage('tasks')
    } catch (error) {
      setTaskMessage(getErrorMessage(error, 'Impossible de contacter le serveur.'))
    }
  }

  async function handleToggleTask(task) {
    setTaskMessage('')
    try {
      const response = await fetch(`${API_URL}/tasks/${encodeURIComponent(task.id)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ completed: !task.completed }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Impossible de modifier cette tâche.')
      setTasks((currentTasks) => currentTasks.map((item) => item.id === task.id ? data : item))
    } catch (error) {
      setTaskMessage(getErrorMessage(error, 'Impossible de contacter le serveur.'))
    }
  }

  async function handleDeleteTask(task) {
    setTaskMessage('')
    try {
      const response = await fetch(`${API_URL}/tasks/${encodeURIComponent(task.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = response.headers.get('content-type')?.includes('application/json')
        ? await response.json()
        : {}
      if (!response.ok) throw new Error(data.message || 'Impossible de supprimer cette tâche.')
      setTasks((currentTasks) => currentTasks.filter((item) => item.id !== task.id))
      setTaskMessage('Tâche supprimée.')
    } catch (error) {
      setTaskMessage(getErrorMessage(error, 'Impossible de contacter le serveur.'))
    }
  }

  if (!token) return <Login onLogin={handleLogin} />

  const displayName = userName || email.split('@')[0] || 'Mon profil'
  const providerName = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram' }[authProvider] || 'E-mail et mot de passe'
  const completedCount = tasks.filter((task) => task.completed).length

  return (
    <div className="workspace">
      <button
        className="menu-launcher"
        type="button"
        aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((isOpen) => !isOpen)}
      >
        <Icon name={menuOpen ? 'close' : 'menu'} />
      </button>

      <button className="profile-bar" type="button" onClick={() => { setPage('profile'); setProfileMessage('') }} aria-label={`Afficher le profil de ${displayName}`} title="Mon profil">
        <span className="profile-photo">
          {photo ? <img src={photo} alt="" /> : <span>{displayName.charAt(0).toUpperCase()}</span>}
          <i><Icon name="camera" size={11} /></i>
        </span>
      </button>

      {menuOpen && (
        <>
          <button className="drawer-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />
          <aside className="menu-drawer" aria-label="Menu">
            <div className="drawer-heading">
              <span className="drawer-brand"><span className="brand-symbol"><Icon name="check" size={16} /></span>todoly</span>
              <button type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)}><Icon name="close" /></button>
            </div>
            <button
              className="drawer-link"
              type="button"
              onClick={() => {
                setPage('tasks')
                setMenuOpen(false)
              }}
            >
              <Icon name="tasks" /><span>Todo list</span>
            </button>
            <button className="drawer-link drawer-logout" type="button" onClick={handleLogout}>
              <Icon name="logout" /><span>Logout</span>
            </button>
          </aside>
        </>
      )}

      <main className="workspace-main">
        <div className="workspace-heading">
          <p className="section-eyebrow">{page === 'home' ? 'VOTRE ESPACE PERSONNEL' : page === 'tasks' ? 'VOTRE ORGANISATION' : page === 'profile' ? 'VOS INFORMATIONS' : 'UN PETIT PAS À LA FOIS'}</p>
          <h1>{page === 'home' ? <>Bonjour, {displayName}<span>.</span></> : page === 'tasks' ? <>Todo list<span>.</span></> : page === 'profile' ? <>Mon profil<span>.</span></> : <>Ajouter une tâche<span>.</span></>}</h1>
          <p>{page === 'home' ? 'Prêt·e à faire avancer vos projets ?' : page === 'tasks' ? 'Voici tout ce que vous avez prévu.' : page === 'profile' ? 'Vos informations personnelles et votre photo.' : 'Notez votre prochaine tâche ici.'}</p>
        </div>

        {profileMessage && <p className="workspace-message" role="status">{profileMessage}</p>}
        {taskMessage && <p className="workspace-message" role="status">{taskMessage}</p>}

        {page === 'home' && (
          <section className="overview">
            <article className="overview-card overview-total">
              <span className="overview-icon"><Icon name="tasks" /></span>
              <p>Mes tâches</p>
              <strong>{tasks.length}</strong>
              <span className="overview-caption">dans votre liste</span>
            </article>
            <article className="overview-card overview-done">
              <span className="overview-icon"><Icon name="check" /></span>
              <p>Terminées</p>
              <strong>{completedCount}</strong>
              <span className="overview-caption">bravo pour vos progrès</span>
            </article>
            <section className="recent-card">
              <div className="recent-heading">
                <div><p className="section-eyebrow">À FAIRE</p><h2>Mes tâches récentes</h2></div>
                <button type="button" className="text-button" onClick={() => setPage('tasks')}>Tout voir →</button>
              </div>
              <TaskItems tasks={tasks.slice(0, 4)} loading={tasksLoading} onToggle={handleToggleTask} onDelete={handleDeleteTask} />
            </section>
          </section>
        )}

        {page === 'tasks' && (
          <section className="recent-card full-list-card">
            <div className="recent-heading">
              <div><p className="section-eyebrow">TODO LIST</p><h2>Toutes mes tâches</h2></div>
              <button type="button" className="text-button" onClick={() => setPage('add')}><Icon name="plus" size={16} /> Ajouter</button>
            </div>
            <TaskItems tasks={tasks} loading={tasksLoading} onToggle={handleToggleTask} onDelete={handleDeleteTask} />
          </section>
        )}

        {page === 'profile' && (
          <section className="profile-card">
            <div className="profile-card-photo">
              {photo ? <img src={photo} alt={`Photo de profil de ${displayName}`} /> : <span>{displayName.charAt(0).toUpperCase()}</span>}
            </div>
            <div className="profile-card-info">
              <p className="section-eyebrow">PROFIL</p>
              <h2>{displayName}</h2>
              <dl className="profile-info-list">
                <div><dt>Adresse e-mail</dt><dd>{email || 'Non renseignée'}</dd></div>
                <div><dt>Connexion avec</dt><dd>{providerName}</dd></div>
              </dl>
              <label className="profile-photo-action">
                <Icon name="camera" size={16} />
                Changer ma photo
                <input id="profile-photo" type="file" accept="image/*" onChange={handleProfilePhoto} />
              </label>
            </div>
          </section>
        )}

        {page === 'add' && (
          <section className="add-card">
            <span className="add-card-icon"><Icon name="plus" size={22} /></span>
            <h2>Qu’aimeriez-vous faire ?</h2>
            <p>Une tâche à la fois, et votre liste devient plus légère.</p>
            <form className="add-task-form" onSubmit={handleAddTask}>
              <label htmlFor="new-task">Nom de la tâche</label>
              <input
                id="new-task"
                type="text"
                placeholder="Ex. Préparer la présentation"
                value={taskTitle}
                onChange={(event) => setTaskTitle(event.target.value)}
                maxLength={120}
                required
              />
              <button type="submit"><Icon name="plus" size={18} /> Ajouter à mes tâches</button>
            </form>
          </section>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navigation principale">
        <button className={page === 'home' ? 'active' : ''} type="button" onClick={() => setPage('home')}>
          <Icon name="home" size={20} /><span>Accueil</span>
        </button>
        <button className={page === 'tasks' ? 'active' : ''} type="button" onClick={() => setPage('tasks')}>
          <Icon name="tasks" size={20} /><span>Mes tâches</span>
        </button>
        <button className={page === 'add' ? 'active' : ''} type="button" onClick={() => setPage('add')}>
          <Icon name="plus" size={20} /><span>Ajouter</span>
        </button>
      </nav>
    </div>
  )
}

function TaskItems({ tasks, loading, onToggle, onDelete }) {
  if (loading) return <p className="list-feedback">Chargement de vos tâches…</p>
  if (tasks.length === 0) {
    return (
      <div className="empty-list">
        <span className="empty-list-icon"><Icon name="tasks" size={20} /></span>
        <p>Votre liste est vide pour le moment.</p>
        <span>Ajoutez une tâche pour commencer.</span>
      </div>
    )
  }

  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <li className={`task-row${task.completed ? ' completed' : ''}`} key={task.id}>
          <button
            type="button"
            className="task-checkbox"
            aria-label={task.completed ? `Marquer ${task.title} comme à faire` : `Marquer ${task.title} comme terminée`}
            aria-pressed={task.completed}
            onClick={() => onToggle(task)}
          >
            {task.completed && <Icon name="check" size={15} />}
          </button>
          <span className="task-title">{task.title}</span>
          <span className="task-state">{task.completed ? 'Terminée' : 'À faire'}</span>
          <button
            type="button"
            className="task-delete"
            aria-label={`Supprimer ${task.title}`}
            title="Supprimer cette tâche"
            onClick={() => onDelete(task)}
          >
            <Icon name="trash" size={16} />
          </button>
        </li>
      ))}
    </ul>
  )
}

export default App
