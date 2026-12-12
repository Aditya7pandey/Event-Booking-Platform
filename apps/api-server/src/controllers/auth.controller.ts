import prisma from "@repo/db";
import { Request, Response } from "express";
import * as z from "zod";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const registerSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

function publicUser(user: {
  id: string;
  name: string | null;
  email: string;
  role: "ADMIN" | "USER";
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "ADMIN" ? "admin" : "user",
  };
}

function validationMessage(error: z.ZodError) {
  return error.issues.map((issue) => issue.message).join(", ");
}

function signToken(userId: string, role: "ADMIN" | "USER") {
  return jwt.sign(
    { userId, role },
    process.env.JWT_SECRET as string,
  );
}

const register = async (req: Request, res: Response) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({ message: validationMessage(result.error) });
    }

    const { name, email, password } = result.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: "USER",
      },
    });

    return res.status(201).json({
      token: signToken(user.id, user.role),
      user: publicUser(user),
    });
  } catch (error) {
    if (error instanceof Error) {
      console.error("register " + error.message);
      return res.status(500).json({ message: error.message });
    }
  }
};

const login = async (req: Request, res: Response) => {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({ message: validationMessage(result.error) });
    }

    const { email, password } = result.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return res.status(401).json({ message: "Invalid password or user email" });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: "Invalid password or user email" });
    }

    return res.status(200).json({
      token: signToken(user.id, user.role),
      user: publicUser(user),
    });
  } catch (error) {
    if (error instanceof Error) {
      console.error("login " + error.message);
      return res.status(500).json({ message: error.message });
    }
  }
};

export { register, login };