import { UserProfile, Quiz, Submission, UserRole, Section } from "../types";

const API_BASE = "/api";

export const api = {
  // Users
  async getUser(uid: string): Promise<UserProfile | null> {
    try {
      const res = await fetch(`${API_BASE}/users/${uid}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      console.error("API error:", e);
      return null;
    }
  },

  async saveUser(profile: UserProfile): Promise<void> {
    await fetch(`${API_BASE}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
  },

  // Quizzes
  async getQuizzes(professorId?: string): Promise<Quiz[]> {
    const url = professorId ? `${API_BASE}/quizzes?professorId=${professorId}` : `${API_BASE}/quizzes`;
    const res = await fetch(url);
    if (!res.ok) return [];
    return await res.json();
  },

  async getQuiz(id: string): Promise<Quiz | null> {
    const res = await fetch(`${API_BASE}/quizzes/${id}`);
    if (!res.ok) return null;
    return await res.json();
  },

  async saveQuiz(quiz: Quiz): Promise<void> {
    await fetch(`${API_BASE}/quizzes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(quiz),
    });
  },

  async deleteQuiz(id: string): Promise<void> {
    await fetch(`${API_BASE}/quizzes/${id}`, { method: "DELETE" });
  },

  // Submissions
  async getSubmissions(filters: { quizId?: string; studentId?: string; professorId?: string }): Promise<Submission[]> {
    const params = new URLSearchParams();
    if (filters.quizId) params.append("quizId", filters.quizId);
    if (filters.studentId) params.append("studentId", filters.studentId);
    if (filters.professorId) params.append("professorId", filters.professorId);
    
    const res = await fetch(`${API_BASE}/submissions?${params.toString()}`);
    if (!res.ok) return [];
    return await res.json();
  },

  async saveSubmission(submission: Submission): Promise<void> {
    await fetch(`${API_BASE}/submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submission),
    });
  },

  async deleteSubmission(id: string): Promise<void> {
    await fetch(`${API_BASE}/submissions/${id}`, { method: "DELETE" });
  },

  // Admin / Sections
  async getUsers(): Promise<UserProfile[]> {
    const res = await fetch(`${API_BASE}/users`);
    if (!res.ok) return [];
    return await res.json();
  },

  async deleteUser(uid: string): Promise<void> {
    await fetch(`${API_BASE}/users/${uid}`, { method: "DELETE" });
  },

  async getSections(): Promise<Section[]> {
    const res = await fetch(`${API_BASE}/sections`);
    if (!res.ok) return [];
    return await res.json();
  },

  async saveSection(section: Section): Promise<void> {
    await fetch(`${API_BASE}/sections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(section),
    });
  },

  async deleteSection(id: string): Promise<void> {
    await fetch(`${API_BASE}/sections/${id}`, { method: "DELETE" });
  }
};
