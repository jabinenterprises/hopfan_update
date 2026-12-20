import { Request, Response, NextFunction } from "express";
import { validateSession, UserSessionData } from "../services/auth";

export interface AuthenticatedRequest extends Request {
  user?: UserSessionData;
}

export async function attachUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    let token = "";

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else if (req.cookies && req.cookies.hopfan_session) {
      token = req.cookies.hopfan_session;
    }

    if (token) {
      const user = await validateSession(token);
      if (user) {
        req.user = user;
      }
    }
  } catch (error) {
    console.error("Session lookup error:", error);
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      error: {
        message: "Authentication required. Please sign in.",
      },
    });
  }
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      error: {
        message: "Authentication required. Please sign in.",
      },
    });
  }

  const isAdmin = req.user.roles && req.user.roles.includes("admin");
  if (!isAdmin) {
    return res.status(403).json({
      error: {
        message: "Access forbidden. Administrator privileges required.",
      },
    });
  }

  next();
}
