import { createContext, useContext } from "react";
import { isMemberPlayer } from "../utils/member-match.js";

/** The logged-in member's player name (null for guests and staff). Provided once in App.jsx. */
export const MemberContext = createContext(null);

export const useCurrentMember = () => useContext(MemberContext);

/** True when `name` is the logged-in member's player (raw name, case-insensitive). */
export const useIsMember = (name) => isMemberPlayer({ name }, useContext(MemberContext));
