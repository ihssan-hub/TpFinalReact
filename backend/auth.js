const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const router = express.Router();

const users = [];
const tasksByUsername = new Map();
const SECRET_KEY = process.env.JWT_SECRET || 'secret123';
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const providers = {
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    scopes: ['openid', 'email', 'profile'],
  },
  facebook: {
    clientId: process.env.FACEBOOK_APP_ID,
    clientSecret: process.env.FACEBOOK_APP_SECRET,
    authorizationUrl: 'https://www.facebook.com/dialog/oauth',
    scopes: ['email', 'public_profile'],
  },
  instagram: {
    clientId: process.env.INSTAGRAM_CLIENT_ID,
    clientSecret: process.env.INSTAGRAM_CLIENT_SECRET,
    authorizationUrl: 'https://www.instagram.com/oauth/authorize',
    scopes: ['instagram_business_basic'],
  },
};

function getCallbackUrl(req, provider) {
  const backendUrl = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;
  return `${backendUrl}/api/auth/oauth/callback/${provider}`;
}

function getCookieValue(req, name) {
  const cookies = req.headers.cookie || '';
  const cookie = cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : '';
}

function clearOAuthStateCookie(res, provider) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `oauth_state_${provider}=; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=0${secure}`);
}

function redirectToFrontend(res, values, useHash = false) {
  const url = new URL(frontendUrl);
  if (useHash) {
    url.hash = new URLSearchParams(values).toString();
  } else {
    Object.entries(values).forEach(([key, value]) => url.searchParams.set(key, value));
  }
  res.redirect(url.toString());
}

async function getProviderIdentity(provider, code, redirectUri) {
  const settings = providers[provider];
  let tokenResponse;

  if (provider === 'facebook') {
    const tokenUrl = new URL('https://graph.facebook.com/oauth/access_token');
    tokenUrl.search = new URLSearchParams({
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      redirect_uri: redirectUri,
      code,
    }).toString();
    const response = await fetch(tokenUrl);
    tokenResponse = await response.json();
    if (!response.ok) throw new Error(tokenResponse.error?.message || 'Échec de la connexion Facebook.');
  } else {
    const tokenUrl = provider === 'google'
      ? 'https://oauth2.googleapis.com/token'
      : 'https://api.instagram.com/oauth/access_token';
    const body = provider === 'google'
      ? {
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: redirectUri,
          code,
          grant_type: 'authorization_code',
        }
      : {
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: redirectUri,
          code,
          grant_type: 'authorization_code',
        };
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(body),
    });
    tokenResponse = await response.json();
    if (!response.ok) throw new Error(tokenResponse.error_description || tokenResponse.error?.message || 'Échec de la connexion.');
  }

  if (!tokenResponse.access_token) throw new Error('Le fournisseur n’a pas retourné de jeton.');

  let identityUrl;
  if (provider === 'google') {
    identityUrl = 'https://www.googleapis.com/oauth2/v3/userinfo';
  } else if (provider === 'facebook') {
    identityUrl = new URL('https://graph.facebook.com/me');
    identityUrl.search = new URLSearchParams({
      fields: 'id,name,email,picture.type(large)',
      access_token: tokenResponse.access_token,
    }).toString();
  } else {
    identityUrl = new URL('https://graph.instagram.com/me');
    identityUrl.search = new URLSearchParams({
      fields: 'id,username,account_type,profile_picture_url',
      access_token: tokenResponse.access_token,
    }).toString();
  }

  const identityResponse = await fetch(identityUrl, provider === 'google'
    ? { headers: { Authorization: `Bearer ${tokenResponse.access_token}` } }
    : undefined);
  const identity = await identityResponse.json();
  if (!identityResponse.ok || !identity.id) {
    throw new Error(identity.error?.message || 'Impossible de récupérer le profil auprès du fournisseur.');
  }
  if (provider === 'google' && (!identity.email || identity.email_verified !== true)) {
    throw new Error('Google n’a pas confirmé cette adresse e-mail.');
  }

  return {
    username: `${provider}:${identity.id}`,
    email: identity.email || '',
    name: identity.name || identity.username || identity.email || `${provider} ${identity.id}`,
    photo: identity.picture?.data?.url || identity.profile_picture_url || '',
  };
}

router.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: 'Nom complet et mot de passe requis' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Le mot de passe doit contenir au moins 6 caractères' });
    }

    if (users.some((user) => user.username.toLowerCase() === username.trim().toLowerCase())) {
      return res.status(409).json({ message: 'Cet utilisateur existe déjà' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    users.push({ username: username.trim(), password: hashedPassword });

    res.status(201).json({ message: 'Utilisateur enregistré avec succès !' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de l’inscription' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: 'Nom complet et mot de passe requis' });
    }

    const user = users.find((item) => item.username.toLowerCase() === username.trim().toLowerCase());
    if (!user) return res.status(400).json({ message: 'Utilisateur non trouvé' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Mot de passe incorrect' });

    const token = jwt.sign({ username: user.username, email: user.username }, SECRET_KEY, { expiresIn: '1h' });
    res.json({ token, user: { username: user.username, email: user.username } });
  } catch (error) {
    res.status(500).json({ message: 'Erreur lors de la connexion' });
  }
});

router.get('/oauth/:provider', (req, res) => {
  const { provider } = req.params;
  const settings = providers[provider];
  if (!settings) return res.status(404).json({ message: 'Fournisseur de connexion inconnu.' });
  if (!settings.clientId || !settings.clientSecret) {
    return redirectToFrontend(res, { oauth_error: 'provider_not_configured', provider });
  }

  const state = crypto.randomBytes(32).toString('hex');
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `oauth_state_${provider}=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=/api/auth/oauth; Max-Age=600${secure}`);

  const authorizationUrl = new URL(settings.authorizationUrl);
  authorizationUrl.search = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: getCallbackUrl(req, provider),
    response_type: 'code',
    scope: settings.scopes.join(provider === 'facebook' ? ',' : ' '),
    state,
  }).toString();
  if (provider === 'instagram') authorizationUrl.searchParams.set('enable_fb_login', '0');
  res.redirect(authorizationUrl.toString());
});

router.get('/oauth/callback/:provider', async (req, res) => {
  const { provider } = req.params;
  const settings = providers[provider];
  if (!settings) return res.status(404).json({ message: 'Fournisseur de connexion inconnu.' });

  clearOAuthStateCookie(res, provider);
  const stateCookie = getCookieValue(req, `oauth_state_${provider}`);
  if (!stateCookie || typeof req.query.state !== 'string' || stateCookie !== req.query.state) {
    return redirectToFrontend(res, { oauth_error: 'invalid_state', provider });
  }
  if (typeof req.query.error === 'string') {
    return redirectToFrontend(res, { oauth_error: 'provider_denied', provider });
  }
  if (typeof req.query.code !== 'string') {
    return redirectToFrontend(res, { oauth_error: 'missing_code', provider });
  }

  try {
    const identity = await getProviderIdentity(provider, req.query.code, getCallbackUrl(req, provider));
    const token = jwt.sign({ ...identity, provider }, SECRET_KEY, { expiresIn: '1h' });
    redirectToFrontend(res, { token, ...identity, provider }, true);
  } catch (error) {
    console.error(`OAuth ${provider} error:`, error.message);
    redirectToFrontend(res, { oauth_error: 'provider_error', provider });
  }
});

const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Accès interdit' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const verified = jwt.verify(token, SECRET_KEY);
    req.user = verified;
    next();
  } catch (err) {
    res.status(403).json({ message: 'Token invalide' });
  }
};

router.get('/profile', verifyToken, (req, res) => {
  res.json({ message: `Bienvenue ${req.user.username} ! Voici tes données protégées.`, user: req.user });
});

router.get('/tasks', verifyToken, (req, res) => {
  res.json(tasksByUsername.get(req.user.username) || []);
});

router.post('/tasks', verifyToken, (req, res) => {
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  if (!title) return res.status(400).json({ message: 'Le titre de la tâche est requis' });

  const tasks = tasksByUsername.get(req.user.username) || [];
  const task = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title,
    completed: false,
    createdAt: new Date().toISOString()
  };
  tasks.push(task);
  tasksByUsername.set(req.user.username, tasks);
  res.status(201).json(task);
});

router.patch('/tasks/:id', verifyToken, (req, res) => {
  const tasks = tasksByUsername.get(req.user.username) || [];
  const task = tasks.find((item) => item.id === req.params.id);
  if (!task) return res.status(404).json({ message: 'Tâche introuvable' });

  if (typeof req.body.title === 'string' && req.body.title.trim()) {
    task.title = req.body.title.trim();
  }
  if (typeof req.body.completed === 'boolean') {
    task.completed = req.body.completed;
  }

  res.json(task);
});

router.delete('/tasks/:id', verifyToken, (req, res) => {
  const tasks = tasksByUsername.get(req.user.username) || [];
  const remaining = tasks.filter((item) => item.id !== req.params.id);
  if (remaining.length === tasks.length) {
    return res.status(404).json({ message: 'Tâche introuvable' });
  }

  tasksByUsername.set(req.user.username, remaining);
  res.status(204).send();
});

module.exports = router;