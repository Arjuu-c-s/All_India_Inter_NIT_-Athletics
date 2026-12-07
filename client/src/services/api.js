const API_BASE = '/api';

/**
 * Helper to get authorization headers
 */
export function getAuthHeaders(isJson = true) {
  const token = localStorage.getItem('token');
  const headers = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

/**
 * Universal API fetch wrapper with JSON parsing and error handling
 */
async function request(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const isFormData = options.body instanceof FormData;

  const config = {
    ...options,
    headers: {
      ...getAuthHeaders(!isFormData),
      ...(options.headers || {})
    }
  };

  const response = await fetch(url, config);

  // Handle binary downloads (PDF, Excel .xlsx, CSV)
  const contentType = response.headers.get('content-type') || '';
  if (
    contentType.includes('application/pdf') ||
    contentType.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') ||
    contentType.includes('text/csv')
  ) {
    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }
    return response.blob();
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  return data;
}

export const api = {
  // Auth & Admin Credentials
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),
  getMe: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changeOwnPassword: (currentPassword, newPassword) =>
    request('/auth/change-own-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    }),
  updateAdminCredentials: ({ currentPassword, newUsername, newPassword }) =>
    request('/auth/admin-credentials', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newUsername, newPassword })
    }),

  // Settings (Global, Athletics-only, Yoga-only)
  getSettings: () => request('/settings'),
  updateSettings: (settingsData) =>
    request('/settings', {
      method: 'PUT',
      body: JSON.stringify(settingsData)
    }),
  updateAthleticsSettings: (athleticsData) =>
    request('/settings/athletics', {
      method: 'PUT',
      body: JSON.stringify(athleticsData)
    }),
  updateYogaSettings: (yogaData) =>
    request('/settings/yoga', {
      method: 'PUT',
      body: JSON.stringify(yogaData)
    }),
  resetMeetFresh: (adminPassword) =>
    request('/admin/reset-meet-fresh', {
      method: 'POST',
      body: JSON.stringify({ adminPassword })
    }),

  // Admin Accounts & Password Reveal
  getAccounts: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    const query = new URLSearchParams(cleanParams).toString();
    return request(query ? `/admin/accounts?${query}` : '/admin/accounts');
  },
  createAccount: (accountData) =>
    request('/admin/accounts', {
      method: 'POST',
      body: JSON.stringify(accountData)
    }),
  updateAccount: (userId, accountData) =>
    request(`/admin/accounts/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(accountData)
    }),
  deleteAccount: (userId) =>
    request(`/admin/accounts/${userId}`, {
      method: 'DELETE'
    }),
  toggleAccountStatus: (userId, status) =>
    request(`/admin/accounts/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  resetAccountPassword: (userId, newPassword) =>
    request(`/admin/accounts/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword })
    }),
  reauthRevealPassword: (adminPassword, targetUserId) =>
    request('/admin/reauth-reveal-password', {
      method: 'POST',
      body: JSON.stringify({ adminPassword, targetUserId })
    }),
  getAuditLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/admin/audit-logs?${query}`);
  },
  getStats: () => request('/admin/stats'),

  // Bib Numbers
  assignBibNumber: (participantId, bibNumber) =>
    request('/admin/bib-numbers/assign', {
      method: 'POST',
      body: JSON.stringify({ participantId, bibNumber })
    }),
  unassignBibNumber: (participantId) =>
    request('/admin/bib-numbers/unassign', {
      method: 'POST',
      body: JSON.stringify({ participantId })
    }),
  bulkAssignBibNumbers: (options) =>
    request('/admin/bib-numbers/bulk-assign', {
      method: 'POST',
      body: JSON.stringify(options)
    }),

  // NITs
  getNits: () => request('/nits'),
  getNit: (id) => request(`/nits/${id}`),
  createNit: (nitData) =>
    request('/nits', {
      method: 'POST',
      body: JSON.stringify(nitData)
    }),
  updateNit: (id, nitData) =>
    request(`/nits/${id}`, {
      method: 'PUT',
      body: JSON.stringify(nitData)
    }),

  // Athletics Events
  getEvents: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/events?${query}`);
  },
  getEvent: (id) => request(`/events/${id}`),
  createEvent: (eventData) =>
    request('/events', {
      method: 'POST',
      body: JSON.stringify(eventData)
    }),
  updateEvent: (id, eventData) =>
    request(`/events/${id}`, {
      method: 'PUT',
      body: JSON.stringify(eventData)
    }),
  deleteEvent: (id) =>
    request(`/events/${id}`, {
      method: 'DELETE'
    }),

  // Athletics Participants & Secure Photos
  getParticipants: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/participants?${query}`);
  },
  createParticipant: (participantData) =>
    request('/participants', {
      method: 'POST',
      body: participantData instanceof FormData ? participantData : JSON.stringify(participantData)
    }),
  updateParticipant: (id, participantData) =>
    request(`/participants/${id}`, {
      method: 'PUT',
      body: participantData instanceof FormData ? participantData : JSON.stringify(participantData)
    }),
  deleteParticipant: (id) =>
    request(`/participants/${id}`, {
      method: 'DELETE'
    }),

  // Athletics Registration & Submission
  getRegistrationSummary: (nitId) => request(`/registrations/summary/${nitId}`),
  submitRegistration: (nitId) =>
    request(`/registrations/submit/${nitId}`, {
      method: 'POST'
    }),
  unlockRegistration: (nitId, reason) =>
    request(`/registrations/unlock/${nitId}`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),

  // Athletics Reports, PDF, Excel Exports & ID Cards
  getEventReport: (eventId) => request(`/reports/event/${eventId}`),
  downloadEventPdf: (eventId) => request(`/reports/event/${eventId}/pdf`),
  downloadAllEventsExcel: () => request('/reports/events/excel'),
  downloadEventExcel: (eventId) => request(`/reports/event/${eventId}/excel`),
  getInstituteReport: (nitId) => request(`/reports/institute/${nitId}`),
  downloadInstitutePdf: (nitId) => request(`/reports/institute/${nitId}/pdf`),
  downloadAllInstitutesExcel: (nitId = null) =>
    request(nitId ? `/reports/institutes/excel?nitId=${nitId}` : '/reports/institutes/excel'),
  downloadInstituteExcel: (nitId) => request(`/reports/institute/${nitId}/excel`),
  downloadParticipantExcel: (nitId = null) =>
    request(nitId ? `/reports/export-excel?nitId=${nitId}` : '/reports/export-excel'),
  downloadInstituteIdCardsPdf: (nitId) => request(`/reports/institute/${nitId}/idcards`),
  downloadParticipantIdCardPdf: (participantId) =>
    request(`/reports/participant/${participantId}/idcard`),

  // Yoga Registration, Quotas, Submissions & Reports
  getYogaSummary: (nitId) => request(`/yoga/summary/${nitId}`),
  getYogaNits: () => request('/yoga/nits'),
  getYogaParticipants: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    const query = new URLSearchParams(cleanParams).toString();
    return request(query ? `/yoga/participants?${query}` : '/yoga/participants');
  },
  createYogaParticipant: (formData) =>
    request('/yoga/participants', {
      method: 'POST',
      body: formData
    }),
  updateYogaParticipant: (id, formData) =>
    request(`/yoga/participants/${id}`, {
      method: 'PUT',
      body: formData
    }),
  deleteYogaParticipant: (id) =>
    request(`/yoga/participants/${id}`, {
      method: 'DELETE'
    }),
  submitYogaRegistration: (nitId) =>
    request(`/yoga/submit/${nitId}`, { method: 'POST' }),
  unlockYogaRegistration: (nitId, reason) =>
    request(`/yoga/unlock/${nitId}`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  downloadYogaInstitutePdf: (nitId) => request(`/yoga/reports/institute/${nitId}/pdf`),
  downloadYogaInstituteExcel: (nitId) => request(`/yoga/reports/institute/${nitId}/excel`),
  downloadAllYogaInstitutesExcel: () => request('/yoga/reports/institutes/excel'),
  downloadYogaInstituteIdCardsPdf: (nitId) => request(`/yoga/reports/institute/${nitId}/idcards`),
  downloadYogaParticipantIdCardPdf: (participantId) =>
    request(`/yoga/reports/participant/${participantId}/idcard`),

  // Managers & Staff Officials (Athletics & Yoga)
  getOfficials: (params = {}) => {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    );
    const query = new URLSearchParams(cleanParams).toString();
    return request(query ? `/officials?${query}` : '/officials');
  },
  createOfficial: (formData) =>
    request('/officials', {
      method: 'POST',
      body: formData
    }),
  updateOfficial: (id, formData) =>
    request(`/officials/${id}`, {
      method: 'PUT',
      body: formData
    }),
  deleteOfficial: (id) =>
    request(`/officials/${id}`, {
      method: 'DELETE'
    }),
  downloadOfficialInstituteIdCardsPdf: (nitId, sport) =>
    request(`/officials/reports/institute/${nitId}/idcards?sport=${sport}`),
  downloadOfficialIdCardPdf: (officialId) =>
    request(`/officials/reports/${officialId}/idcard`)
};
