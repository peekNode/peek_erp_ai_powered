/**
 * 🔒 Utility for handling JWT tokens
 */

export interface DecodedToken {
  sub: string;
  roles: string[];
  iat: number;
  exp: number;
  type: string;
  /** Only in refresh tokens: "Remember me" was ticked */
  remember?: boolean;
}

/**
 * 🧩 Decodes a JWT token without external libraries
 */
export const decodeJwt = (token: string): DecodedToken | null => {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    console.error('Failed to decode JWT:', error);
    return null;
  }
};

/**
 * ⏰ Checks if the token is completely expired
 */
export const isTokenExpired = (token: string | null): boolean => {
  if (!token) return true;
  const decoded = decodeJwt(token);
  if (!decoded) return true;
  
  const currentTime = Math.floor(Date.now() / 1000);
  return decoded.exp < currentTime;
};

/**
 * ⏳ Checks if the token is within the 80-90% expiration window
 * Useful for proactive refreshes.
 */
export const isTokenNearExpiry = (token: string | null, thresholdPercent = 0.8): boolean => {
  if (!token) return false;
  const decoded = decodeJwt(token);
  if (!decoded) return false;

  const currentTime = Math.floor(Date.now() / 1000);
  const totalDuration = decoded.exp - decoded.iat;
  const timeElapsed = currentTime - decoded.iat;
  
  return timeElapsed / totalDuration >= thresholdPercent;
};
