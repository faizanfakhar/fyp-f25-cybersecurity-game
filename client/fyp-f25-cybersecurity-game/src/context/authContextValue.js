// ============================================================
// authContextValue.js — Shared context object
// Kept separate from AuthContext.jsx so the provider file only
// exports a component (keeps React Fast Refresh happy).
// ============================================================

import { createContext } from "react";

export const AuthContext = createContext({});
