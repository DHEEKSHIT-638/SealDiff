export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {Array<{ path?: string, message?: string }>} [details=[]]
   */
  constructor(status, code, message, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

/**
 * Same-origin JSON API request helper. Never sends cookies cross-origin or reads httpOnly cookies.
 * @param {string} path
 * @param {{ method?: string, body?: unknown, skipUnauthorizedCallback?: boolean }} [options]
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, skipUnauthorizedCallback = false } = options;
  const headers = { Accept: 'application/json' };
  const init = {
    method,
    credentials: 'same-origin',
    headers
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api/v1${path}`, init);
  } catch {
    throw new ApiError(
      0,
      'NETWORK_OFFLINE',
      'Unable to reach the Sealdiff server. Check your connection or wait if the server is waking up.'
    );
  }

  if (response.status === 204) {
    return null;
  }

  let data;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errBody = data?.error || {};
    const code =
      errBody.code ||
      (response.status === 502 || response.status === 503 ? 'SERVER_WAKING' : 'REQUEST_FAILED');
    const details = Array.isArray(errBody.details) ? errBody.details : [];
    const detailSummary = details
      .map((d) => d?.message)
      .filter(Boolean)
      .slice(0, 3)
      .join(' ');
    const message =
      (errBody.message && errBody.message !== 'The request could not be accepted.'
        ? errBody.message
        : detailSummary || errBody.message) ||
      (response.status === 502 || response.status === 503
        ? 'Server is waking up or temporarily unavailable. Please retry in a moment.'
        : 'Request failed.');
    if (response.status === 401 && !skipUnauthorizedCallback && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(response.status, code, message, details);
  }

  return data;
}

export const authApi = {
  me: () => apiRequest('/auth/me', { skipUnauthorizedCallback: true }),
  register: (payload) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true
    }),
  login: (payload) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true
    }),
  logout: () => apiRequest('/auth/logout', { method: 'POST', skipUnauthorizedCallback: true })
};

export const projectsApi = {
  list: () => apiRequest('/projects'),
  create: (payload) => apiRequest('/projects', { method: 'POST', body: payload }),
  get: (projectId) => apiRequest(`/projects/${projectId}`),
  rename: (projectId, payload) =>
    apiRequest(`/projects/${projectId}`, { method: 'PATCH', body: payload }),
  initKeyCheck: (projectId, payload) =>
    apiRequest(`/projects/${projectId}/key-check`, { method: 'PUT', body: payload }),
  matrix: (projectId) => apiRequest(`/projects/${projectId}/matrix`)
};

export const environmentsApi = {
  create: (projectId, payload) =>
    apiRequest(`/projects/${projectId}/environments`, { method: 'POST', body: payload }),
  update: (projectId, environmentId, payload) =>
    apiRequest(`/projects/${projectId}/environments/${environmentId}`, {
      method: 'PATCH',
      body: payload
    }),
  remove: (projectId, environmentId) =>
    apiRequest(`/projects/${projectId}/environments/${environmentId}`, { method: 'DELETE' })
};

export const snapshotsApi = {
  upload: (projectId, environmentId, payload) =>
    apiRequest(`/projects/${projectId}/environments/${environmentId}/snapshots`, {
      method: 'POST',
      body: payload
    }),
  history: (projectId, environmentId) =>
    apiRequest(
      environmentId
        ? `/projects/${projectId}/snapshots?environmentId=${encodeURIComponent(environmentId)}`
        : `/projects/${projectId}/snapshots`
    )
};

export const waiversApi = {
  list: (projectId) => apiRequest(`/projects/${projectId}/waivers`),
  create: (projectId, payload) =>
    apiRequest(`/projects/${projectId}/waivers`, { method: 'POST', body: payload }),
  remove: (projectId, waiverId) =>
    apiRequest(`/projects/${projectId}/waivers/${waiverId}`, { method: 'DELETE' })
};

export const rulesApi = {
  upsert: (projectId, variableName, payload) =>
    apiRequest(`/projects/${projectId}/rules/${encodeURIComponent(variableName)}`, {
      method: 'PUT',
      body: payload
    }),
  remove: (projectId, variableName) =>
    apiRequest(`/projects/${projectId}/rules/${encodeURIComponent(variableName)}`, {
      method: 'DELETE'
    })
};

export const tokensApi = {
  list: (projectId) => apiRequest(`/projects/${projectId}/tokens`),
  create: (projectId, payload) =>
    apiRequest(`/projects/${projectId}/tokens`, { method: 'POST', body: payload }),
  revoke: (projectId, tokenId) =>
    apiRequest(`/projects/${projectId}/tokens/${tokenId}`, { method: 'DELETE' })
};
