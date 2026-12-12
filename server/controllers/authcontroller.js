import { User } from '../models/User.js';
import bcrypt from 'bcrypt';
import jwt from "jsonwebtoken";

const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
};

function signAuthToken(userId) {
    return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '10d' });
}

function setAuthCookie(res, token) {
    res.cookie("token", token, {
        ...COOKIE_OPTIONS,
        maxAge: 10 * 24 * 60 * 60 * 1000, // 10 days
    });
}

function formatUserResponse(user) {
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
    };
}

export async function signup(req, res) {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) {
        return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) {
        return res.status(400).json({ message: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email: normalizedEmail, passwordHash });

    const token = signAuthToken(user._id);
    setAuthCookie(res, token);
    res.json({
        user: formatUserResponse(user),
        token,
    });
}

export async function login(req, res) {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ message: 'Email and password are required' });
    }
    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) {
        return res.status(400).json({ message: 'Invalid credentials' });
    }
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
        return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = signAuthToken(user._id);
    setAuthCookie(res, token);
    res.json({
        user: formatUserResponse(user),
        token,
    });
}

export async function logout(req, res) {
    res.clearCookie("token", COOKIE_OPTIONS);
    res.json({ ok: true });
}

export async function me(req, res) {
    res.json({ user: formatUserResponse(req.user) });
}
 