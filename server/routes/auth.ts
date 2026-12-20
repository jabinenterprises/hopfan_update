import { Router, Request, Response } from "express";
import {
  loginUser,
  destroySession,
  registerUser,
  changeUserPassword,
} from "../services/auth";
import { AuthenticatedRequest, requireAuth } from "../middleware/auth";

export const authRouter = Router();

authRouter.post("/register", async (req: Request, res: Response) => {
  try {
    const { email, password, confirmPassword, displayName, name } = req.body || {};
    const finalName = (displayName || name || "").trim();

    if (!finalName) {
      return res.status(400).json({
        error: {
          message: "Full name is required.",
          fields: { displayName: "Full name is required." },
        },
      });
    }

    if (!email || !String(email).trim()) {
      return res.status(400).json({
        error: {
          message: "Email address is required.",
          fields: { email: "Email is required." },
        },
      });
    }

    if (!password || String(password).length < 8) {
      return res.status(400).json({
        error: {
          message: "Password must be at least 8 characters long.",
          fields: { password: "Password must be at least 8 characters." },
        },
      });
    }

    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({
        error: {
          message: "Password and confirm password do not match.",
          fields: { confirmPassword: "Passwords do not match." },
        },
      });
    }

    const newUser = await registerUser({
      email: String(email),
      password: String(password),
      displayName: finalName,
    });

    res.status(201).json({
      data: {
        user: newUser,
        message: "Account created successfully. You can now sign in.",
      },
    });
  } catch (error: any) {
    const msg = error?.message || "Registration failed.";
    const status = msg.includes("already exists") ? 409 : 400;
    res.status(status).json({
      error: {
        message: msg,
      },
    });
  }
});

authRouter.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({
        error: {
          message: "Email address and password are required.",
          fields: {
            ...(!email ? { email: "Email is required." } : {}),
            ...(!password ? { password: "Password is required." } : {}),
          },
        },
      });
    }

    const authResult = await loginUser(String(email), String(password));
    if (!authResult) {
      return res.status(401).json({
        error: {
          message: "Invalid email or password.",
        },
      });
    }

    // Set cookie
    const sameSiteVal = (process.env.COOKIE_SAME_SITE as "lax" | "strict" | "none") || "lax";
    const isSecure = process.env.COOKIE_SECURE === "true" || sameSiteVal === "none";
    res.cookie("hopfan_session", authResult.token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: sameSiteVal,
      domain: process.env.COOKIE_DOMAIN || undefined,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      path: "/",
    });

    res.json({
      data: {
        token: authResult.token,
        user: authResult.user,
      },
    });
  } catch (error) {
    console.error("Login route error:", error);
    res.status(500).json({
      error: {
        message: "An internal error occurred during sign-in.",
      },
    });
  }
});

authRouter.post("/logout", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    let token = "";
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7).trim();
    } else if (req.cookies && req.cookies.hopfan_session) {
      token = req.cookies.hopfan_session;
    }

    if (token) {
      await destroySession(token);
    }

    res.clearCookie("hopfan_session", {
      path: "/",
      domain: process.env.COOKIE_DOMAIN || undefined,
    });
    res.json({ data: { message: "Signed out successfully." } });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({
      error: {
        message: "An error occurred during sign out.",
      },
    });
  }
});

authRouter.get("/me", async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      error: {
        message: "Not authenticated.",
      },
    });
  }

  res.json({
    data: req.user,
  });
});

authRouter.post(
  "/change-password",
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { currentPassword, newPassword, confirmPassword } = req.body || {};

      if (!currentPassword) {
        return res.status(400).json({
          error: {
            message: "Current password is required.",
            fields: { currentPassword: "Current password is required." },
          },
        });
      }

      if (!newPassword || String(newPassword).length < 8) {
        return res.status(400).json({
          error: {
            message: "New password must be at least 8 characters long.",
            fields: { newPassword: "New password must be at least 8 characters." },
          },
        });
      }

      if (newPassword !== confirmPassword) {
        return res.status(400).json({
          error: {
            message: "New password and confirmation do not match.",
            fields: { confirmPassword: "Passwords do not match." },
          },
        });
      }

      if (currentPassword === newPassword) {
        return res.status(400).json({
          error: {
            message: "New password cannot be the same as your current password.",
            fields: { newPassword: "Must be different from current password." },
          },
        });
      }

      const result = await changeUserPassword(
        req.user!.id,
        String(currentPassword),
        String(newPassword),
        String(confirmPassword)
      );

      res.json({
        data: result,
      });
    } catch (error: any) {
      const msg = error?.message || "Failed to update password.";
      res.status(400).json({
        error: {
          message: msg,
        },
      });
    }
  }
);
