import { supabase } from "./client.js";
import * as Auth from "./auth.js";
export async function getAllUsers() {
    if (!(await Auth.isAdmin()))
        return [];
    const { data, error } = await supabase
        .from("profiles")
        .select("id, username, is_admin");
    if (error) {
        console.error(error);
        return [];
    }
    return data;
}
