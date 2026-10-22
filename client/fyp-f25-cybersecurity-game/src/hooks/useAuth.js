// ============================================================
// useAuth.js — Access the auth context from any component
// ============================================================

import { useContext } from "react";
import { AuthContext } from "../context/authContextValue";

export const useAuth = () => useContext(AuthContext);
