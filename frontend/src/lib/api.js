// API Client for Foodtruck Apollo
// Signed in, work is kept by the server. Signed out, the same calls are answered from this browser.
import { DEVICE_PATHS, SIGN_IN_NEEDED, deviceStore } from './deviceStore.mjs';

const API_BASE = (import.meta.env || {}).VITE_BACKEND_URL || '';

export const SESSION_ENDED = 'You were signed out, so this was not saved. Sign in and try again.';
export const SIGNED_OUT = 'You were signed out. Sign in again.';

// These work without knowing whether anyone is signed in.
const OPEN_PATHS = new Set([
  '/api/', '/api/shop', '/api/auth/me', '/api/auth/login', '/api/auth/register',
  '/api/auth/reset-password', '/api/auth/logout',
]);

// Leaves out what is not given. The first truck has no id, so plain addresses keep pointing at it.
const address = (path, query) => {
  const given = Object.entries(query).filter(([key, value]) => value !== undefined && value !== null && (value !== '' || key === 'base'));
  return given.length ? `${path}?${new URLSearchParams(given)}` : path;
};
const forTruck = (path, truckId) => address(path, { truck_id: truckId });

// Saves that replace what was there take { base }: when the save this screen started from was made
// (its created_at), or "" when nothing was saved yet. If there is a newer one by now, the save is
// refused with status 412 instead of wiping it. Leave base out to save over whatever is there.

export class ApiClient {
  constructor({ device = deviceStore } = {}) {
    this.baseUrl = API_BASE;
    this.timeout = 15000;
    this.device = device;
    // "device" (signed out), "account", or "unreachable" (signed in before, and the server cannot say).
    this.mode = null;
    this.onSessionEnded = null;
    this.sessionReady = new Promise((resolve) => { this.settleSession = resolve; });
  }

  // Calls made before the session check finishes wait here, so a screen can ask at once.
  setSession(mode) {
    this.mode = mode;
    this.settleSession();
  }

  async request(endpoint, { timeout = this.timeout, ...options } = {}) {
    const path = endpoint.split('?')[0];
    const open = OPEN_PATHS.has(path);
    const method = options.method || 'GET';
    if (!open) {
      await this.sessionReady;
      if (this.mode === 'device') {
        if (DEVICE_PATHS.test(path)) {
          return this.device.request(method, endpoint, options.body === undefined ? undefined : JSON.parse(options.body));
        }
        throw Object.assign(new Error(SIGN_IN_NEEDED), { status: 401 });
      }
    }
    // Remember who was asking: the session can end while this request is on its way.
    const asAccount = this.mode === 'account';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        signal: controller.signal,
        credentials: 'include', // Always include cookies for auth
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let message = response.status === 401 ? SIGN_IN_NEEDED : 'The server could not do that just now. Please try again.';
        let savedAt;
        try {
          const { detail } = await response.json();
          if (typeof detail === 'string') message = detail;
          else if (Array.isArray(detail)) message = detail.map((item) => item.msg).join('. ');
          else if (typeof detail?.message === 'string') ({ message, saved_at: savedAt } = detail);
        } catch {}
        const requestError = new Error(message);
        requestError.status = response.status;
        if (savedAt) requestError.savedAt = savedAt;
        if (response.status === 401 && asAccount && !open) {
          requestError.message = method === 'GET' ? SIGNED_OUT : SESSION_ENDED;
          requestError.sessionEnded = true;
          if (this.mode === 'account') this.onSessionEnded?.();
        }
        throw requestError;
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error('The server took too long to respond. Please try again.');
      }
      if (error instanceof TypeError) {
        throw new Error('The server could not be reached. Check your internet connection and try again.');
      }
      if (error instanceof SyntaxError) {
        throw new Error('The server could not do that just now. Please try again.');
      }
      throw error;
    }
  }

  // Whether there is a server, and what is switched on there.
  async getServerStatus() {
    return this.request('/api/');
  }

  // Where each tool stands, for the home screen.
  async getSummary(truckId) {
    return this.request(forTruck('/api/summary', truckId));
  }

  // Truck Design endpoints
  async saveTruckDesign(design, truckId, { base } = {}) {
    return this.request(address('/api/truck-designs', { truck_id: truckId, base }), {
      method: 'POST',
      body: JSON.stringify(design),
    });
  }

  async getLatestTruckDesign(truckId) {
    return this.request(forTruck('/api/truck-designs/latest', truckId));
  }

  // Recipe endpoints
  // A recipe with an id is updated, renaming included. A name used by another recipe is refused
  // with status 409 unless { replace: true }.
  async saveRecipe(recipe, { replace = false, base } = {}) {
    const send = (path, method, query) => this.request(address(path, { replace: replace || undefined, ...query }), { method, body: JSON.stringify(recipe) });
    if (!recipe.id) return send('/api/recipes', 'POST');
    try {
      return await send(`/api/recipes/${encodeURIComponent(recipe.id)}`, 'PUT', { base });
    } catch (error) {
      // It was deleted, or its id is from before it moved into the account: keep it as a new one.
      if (error.status !== 404) throw error;
      return send('/api/recipes', 'POST');
    }
  }

  async getRecipes() {
    return this.request('/api/recipes');
  }

  async deleteRecipe(recipeId) {
    return this.request(`/api/recipes/${encodeURIComponent(recipeId)}`, { method: 'DELETE' });
  }

  // Customer Profile endpoints
  async saveCustomerProfile(profile, { base } = {}) {
    return this.request(address('/api/customer-profiles', { base }), {
      method: 'POST',
      body: JSON.stringify(profile),
    });
  }

  async getLatestCustomerProfile() {
    return this.request('/api/customer-profiles/latest');
  }

  // Dish endpoints
  async saveDish(dish, { base } = {}) {
    return this.request(address('/api/dishes', { base }), {
      method: 'POST',
      body: JSON.stringify(dish),
    });
  }

  async getLatestDish() {
    return this.request('/api/dishes/latest');
  }

  // Break-even endpoints
  async saveBreakEvenScenario(scenario, { base } = {}) {
    return this.request(address('/api/break-even', { base }), {
      method: 'POST',
      body: JSON.stringify(scenario),
    });
  }

  async getLatestBreakEven() {
    return this.request('/api/break-even/latest');
  }

  async getBreakEvenScenarios() {
    return this.request('/api/break-even');
  }

  async deleteBreakEvenScenario(scenarioId) {
    return this.request(`/api/break-even/${encodeURIComponent(scenarioId)}`, { method: 'DELETE' });
  }

  // Permit endpoints
  async savePermit(permit) {
    return this.request('/api/permits', {
      method: 'POST',
      body: JSON.stringify(permit),
    });
  }

  async getPermits() {
    return this.request('/api/permits');
  }

  async updatePermit(permitId, changes) {
    return this.request(`/api/permits/${encodeURIComponent(permitId)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
  }

  async updatePermitStatus(permitId, status) {
    return this.updatePermit(permitId, { status });
  }

  async deletePermit(permitId) {
    return this.request(`/api/permits/${permitId}`, { method: 'DELETE' });
  }

  // Kitchen Layout endpoints
  async saveKitchenLayout(layout, truckId, { base } = {}) {
    return this.request(address('/api/kitchen-layouts', { truck_id: truckId, base }), {
      method: 'POST',
      body: JSON.stringify(layout),
    });
  }

  async getLatestKitchenLayout(truckId) {
    return this.request(forTruck('/api/kitchen-layouts/latest', truckId));
  }

  // Scaled Batch endpoints
  async saveScaledBatch(batch, { base } = {}) {
    return this.request(address('/api/scaled-batches', { base }), {
      method: 'POST',
      body: JSON.stringify(batch),
    });
  }

  async getScaledBatches() {
    return this.request('/api/scaled-batches');
  }

  async getLatestScaledBatch() {
    return this.request('/api/scaled-batches/latest');
  }

  async deleteScaledBatch(batchId) {
    return this.request(`/api/scaled-batches/${encodeURIComponent(batchId)}`, { method: 'DELETE' });
  }

  // Payroll Plan endpoints
  async savePayrollPlan(plan, { base } = {}) {
    return this.request(address('/api/payroll-plans', { base }), {
      method: 'POST',
      body: JSON.stringify(plan),
    });
  }

  async getLatestPayrollPlan() {
    return this.request('/api/payroll-plans/latest');
  }

  async getPayrollPlans() {
    return this.request('/api/payroll-plans');
  }

  async deletePayrollPlan(planId) {
    return this.request(`/api/payroll-plans/${encodeURIComponent(planId)}`, { method: 'DELETE' });
  }

  // Authentication endpoints
  async getCurrentUser() {
    return this.request('/api/auth/me');
  }

  async login(credentials) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
  }

  async register(account) {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(account),
    });
  }

  async logout() {
    return this.request('/api/auth/logout', { method: 'POST' });
  }

  async post(endpoint, body, options = {}) {
    return this.request(endpoint, { method: 'POST', body: JSON.stringify(body ?? {}), ...options });
  }

  // Account safety. Each change asks for the password again.
  async resetPassword(details) {
    return this.post('/api/auth/reset-password', details);
  }

  async createRecoveryCode(password) {
    return this.post('/api/auth/recovery-code', { password });
  }

  async changePassword(password, newPassword) {
    return this.post('/api/auth/change-password', { password, new_password: newPassword });
  }

  async signOutEverywhere(password) {
    return this.post('/api/auth/sign-out-everywhere', { password });
  }

  async exportAccount() {
    return this.request('/api/auth/export');
  }

  async deleteAccount(password) {
    return this.post('/api/auth/delete-account', { password }, { timeout: 60000 });
  }

  // Practice money, panel reviews and the paid year
  async getWallet() {
    return this.request('/api/wallet');
  }

  async buyUpgrade(upgradeId) {
    return this.post('/api/wallet/upgrades', { upgrade_id: upgradeId });
  }

  async getShop() {
    return this.request('/api/shop');
  }

  async checkoutItem(itemId) {
    return this.post('/api/shop/checkout', { item_id: itemId, origin_url: window.location.origin });
  }

  async getPurchase(sessionId) {
    return this.request(`/api/shop/checkout/${encodeURIComponent(sessionId)}`);
  }

  async getPanel() {
    return this.request('/api/panel');
  }

  async requestPanelReview() {
    return this.post('/api/panel/reviews', {}, { timeout: 65000 });
  }

  // Several trucks, a real budget and the business plan
  async getTrucks() {
    return this.request('/api/trucks');
  }

  async createTruck(name) {
    return this.post('/api/trucks', { name });
  }

  async deleteTruck(truckId) {
    return this.request(`/api/trucks/${encodeURIComponent(truckId)}`, { method: 'DELETE' });
  }

  async getLatestStartupBudget(truckId) {
    return this.request(forTruck('/api/startup-budgets/latest', truckId));
  }

  async saveStartupBudget(budget, truckId, { base } = {}) {
    return this.post(address('/api/startup-budgets', { truck_id: truckId, base }), budget);
  }

  async getBusinessPlan(truckId) {
    return this.request(forTruck('/api/business-plan', truckId));
  }

  // Training Progress endpoints
  async saveTrainingProgress(progress) {
    return this.request('/api/training-progress', {
      method: 'POST',
      body: JSON.stringify(progress),
    });
  }

  async getTrainingProgress() {
    return this.request('/api/training-progress');
  }

  async getLaunchChecklist() {
    return this.request('/api/launch-checklist');
  }

  async saveLaunchChecklist(checklist) {
    return this.request('/api/launch-checklist', {
      method: 'PUT',
      body: JSON.stringify(checklist),
    });
  }

  // Only what one tap changed: { check: [ids], uncheck: [ids], launch_date }. keepalive lets a tick
  // made just before the page closes still arrive.
  async changeLaunchChecklist(changes) {
    return this.request('/api/launch-checklist', {
      method: 'PATCH',
      body: JSON.stringify(changes),
      keepalive: true,
    });
  }

  // Training Documents
  async uploadTrainingDocument(doc) {
    return this.request('/api/training-documents', {
      method: 'POST',
      body: JSON.stringify(doc),
    });
  }

  async listTrainingDocuments() {
    return this.request('/api/training-documents');
  }

  // The list leaves the files out, so each one is fetched when it is opened.
  async getTrainingDocument(docId) {
    return this.request(`/api/training-documents/${docId}`);
  }

  async updateTrainingDocument(docId, changes) {
    return this.request(`/api/training-documents/${encodeURIComponent(docId)}`, {
      method: 'PATCH',
      body: JSON.stringify(changes),
    });
  }

  async deleteTrainingDocument(docId) {
    return this.request(`/api/training-documents/${docId}`, {
      method: 'DELETE',
    });
  }

  // Simulation Progress endpoints
  async saveSimulationProgress(progress) {
    return this.request('/api/simulation-progress', {
      method: 'POST',
      body: JSON.stringify(progress),
    });
  }

  async getSimulationProgress() {
    return this.request('/api/simulation-progress');
  }

  async clearSimulationProgress() {
    return this.request('/api/simulation-progress', { method: 'DELETE' });
  }

  // Subscription endpoints
  async getSubscriptionStatus() {
    return this.request('/api/subscription/status');
  }

  async cancelSubscription() {
    return this.request('/api/subscription/cancel', { method: 'POST' });
  }
}

export const apiClient = new ApiClient();
export default apiClient;
