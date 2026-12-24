import { supabase } from "./client.js";

let selectedUser: any = null;

export async function signUp(email: string, password: string) {
    return await supabase.auth.signUp({
        email,
        password
    });
}

export async function signIn(email: string, password: string) {
    return await supabase.auth.signInWithPassword({
        email,
        password
    });
}

export async function signOut() {
    return await supabase.auth.signOut();
}

export async function getUser() {
    const {data: { user }} = await supabase.auth.getUser();
    return user;
}

export async function isUserLoggedIn() {
    const user = await supabase.auth.getUser();
    return !user.error;
}

export async function isAdmin() {
    const user = await getUser();
    if (!user) return false;

    const { data, error } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

    if (error) return false;

    return data.is_admin === true;
}

export async function setSelectedUser(user: any) {
    if (user === null) {
        selectedUser = null;
        return true;
    }

    if (!(await isAdmin())) return false;

    selectedUser = user;
    return true;
}

export async function setSelectedUserById(userId: string) {
    if (!(await isAdmin())) return false;

    const { data, error } = await supabase
        .from("profiles")
        .select("id, is_admin")
        .eq("id", userId)
        .single();

    if (error || !data) return false;

    selectedUser = data;
    return true;
}

export async function getSelectedUser() {
    if (selectedUser !== null) return selectedUser;

    const user = await getUser();
    return user ?? null;
}