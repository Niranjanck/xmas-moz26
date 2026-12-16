import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut } from 'firebase/auth';
import { auth } from './firebase';

/** undefined while Firebase restores an earlier sign-in, then whether someone is signed in. */
export function useSignedIn(): boolean | undefined {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => setSignedIn(!!u)), []);
  return signedIn;
}

/** Signs in to the Control room. Resolves to an error message, or null on success. */
export async function signIn(email: string, password: string): Promise<string | null> {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    return null;
  } catch (e) {
    switch ((e as { code?: string }).code) {
      case 'auth/network-request-failed': return 'No internet connection. Try again.';
      case 'auth/too-many-requests': return 'Too many attempts. Wait a few minutes and try again.';
      case 'auth/invalid-credential':
      case 'auth/invalid-email':
      case 'auth/user-not-found':
      case 'auth/wrong-password': return 'Wrong email or password.';
      default: return 'Could not sign in. Try again.';
    }
  }
}

export const signOut = () => fbSignOut(auth);
