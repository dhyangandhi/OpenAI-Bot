import { User } from '../models/User.js';
import bcrypt from 'bcryptjs';
import jwt from "jsonwebtoken";

export async function signup(req, res) {
    const { name, email, password } = req.body;
    if (await User.exists({ email })) {
        return res.status(400).json({ message: 'Email already exists' });
    }

    if (!password) {
        return res.status(400).json({ message: 'Password is required' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User.create({ name, email, password: passwordHash });

    const token = jwt.sign
    ({ 
        id: user._id }, 
        process.env.JWT_SECRET,
        { expiresIn: '10d' });
        res.json({ token })
    res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        paht: "/",
        maxAge: 10 * 24 * 60 * 60 * 1000, // 10 days
    });
    res.json({
        user: {id: user._id, name: user.name, email: user.email, cresatedAt: user.createdAt,},
        token,
    })
}

export async function login(req, res) {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
        return res.status(400).json({ message: 'Invalid credentials' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
        return res.status(400).json({ message: 'Invalid credentials' });
    }
    const token = jwt.sign
    ({

        id: user._id }, 
        process.env.JWT_SECRET, 
        { expiresIn: '10d' 
    });

    res.json({ token });
}

export async function logout(req, res) {
    res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
    })
    res.json({ok: true});
}

export async function me(req, res) {
    const {_id: id, name, email, createdAt} = req.user;
    res.json({user: {id, name, email, createdAt}});
}
 