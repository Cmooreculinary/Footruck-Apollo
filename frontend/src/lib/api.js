// API Client for Foodtruck Apollo
const API_BASE = import.meta.env.VITE_BACKEND_URL || '';

// The first truck has no id, so plain addresses keep pointing at it.
const forTruck = (path, truckId) => (truckId ? `${path}?truck_id=${encodeURIComponent(truckId)}` : path);

class ApiClient {
  constructor() {
    this.baseUrl = API_BASE;
    this.timeout = 15000;
  }

  async request(endpoint, { timeout = this.timeout, ...options } = {}) {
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
        let message = `HTTP error ${response.status}`;
        try {
          const errData = await response.json();
          if (typeof errData.detail === 'string') message = errData.detail;
          else if (Array.isArray(errData.detail)) message = errData.detail.map((item) => item.msg).join('. ');
        } catch {}
        const requestError = new Error(message);
        requestError.status = response.status;
        throw requestError;
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error('The server took too long to respond. Please try again.');
      }
      throw error;
    }
  }

  // Truck Design endpoints
  async saveTruckDesign(design, truckId) {
    return this.request(forTruck('/api/truck-designs', truckId), {
      method: 'POST',
      body: JSON.stringify(design),
    });
  }

  async getTruckDesigns() {
    return this.request('/api/truck-designs');
  }

  async getLatestTruckDesign(truckId) {
    return this.request(forTruck('/api/truck-designs/latest', truckId));
  }

  // Recipe endpoints
  async saveRecipe(recipe) {
    return this.request('/api/recipes', {
      method: 'POST',
      body: JSON.stringify(recipe),
    });
  }

  async getRecipes() {
    return this.request('/api/recipes');
  }

  async getLatestRecipe() {
    return this.request('/api/recipes/latest');
  }

  // Customer Profile endpoints
  async saveCustomerProfile(profile) {
    return this.request('/api/customer-profiles', {
      method: 'POST',
      body: JSON.stringify(profile),
    });
  }

  async getLatestCustomerProfile() {
    return this.request('/api/customer-profiles/latest');
  }

  // Dish endpoints
  async saveDish(dish) {
    return this.request('/api/dishes', {
      method: 'POST',
      body: JSON.stringify(dish),
    });
  }

  async getLatestDish() {
    return this.request('/api/dishes/latest');
  }

  // Assessment endpoints
  async saveAssessment(assessment) {
    return this.request('/api/assessments', {
      method: 'POST',
      body: JSON.stringify(assessment),
    });
  }

  // Break-even endpoints
  async saveBreakEvenScenario(scenario) {
    return this.request('/api/break-even', {
      method: 'POST',
      body: JSON.stringify(scenario),
    });
  }

  async getLatestBreakEven() {
    return this.request('/api/break-even/latest');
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

  async updatePermitStatus(permitId, status) {
    return this.request(`/api/permits/${permitId}?status=${status}`, {
      method: 'PATCH',
    });
  }

  async deletePermit(permitId) {
    return this.request(`/api/permits/${permitId}`, { method: 'DELETE' });
  }

  // Kitchen Layout endpoints
  async saveKitchenLayout(layout, truckId) {
    return this.request(forTruck('/api/kitchen-layouts', truckId), {
      method: 'POST',
      body: JSON.stringify(layout),
    });
  }

  async getLatestKitchenLayout(truckId) {
    return this.request(forTruck('/api/kitchen-layouts/latest', truckId));
  }

  // Scaled Batch endpoints
  async saveScaledBatch(batch) {
    return this.request('/api/scaled-batches', {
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

  // Payroll Plan endpoints
  async savePayrollPlan(plan) {
    return this.request('/api/payroll-plans', {
      method: 'POST',
      body: JSON.stringify(plan),
    });
  }

  async getPayrollPlans() {
    return this.request('/api/payroll-plans');
  }

  async getLatestPayrollPlan() {
    return this.request('/api/payroll-plans/latest');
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

  // Simulated capital, panel reviews and Pro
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

  // Pro: several trucks, a real budget and the business plan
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

  async saveStartupBudget(budget, truckId) {
    return this.post(forTruck('/api/startup-budgets', truckId), budget);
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

  // Customer Profiles
  async getCustomerProfiles() {
    return this.request('/api/customer-profiles');
  }

  // Assessments
  async getAssessments() {
    return this.request('/api/assessments');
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
