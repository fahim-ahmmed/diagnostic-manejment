"use client";
import { createAuthClient } from "better-auth/react";

// baseURL ছাড়া: বর্তমান ডোমেইন (ক্লিনিকের নিজের host) ব্যবহার হয়
export const authClient = createAuthClient();
