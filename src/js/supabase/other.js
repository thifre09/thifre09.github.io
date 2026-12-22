import { supabase } from "./client.js";
import * as Auth from "./auth.js";
async function getAllUsers() {
    if (!(await Auth.isUserLoggedIn()))
        return [];
    const { data, error } = await supabase
        .from("profiles")
        .select("id, is_admin");
    if (error) {
        console.error(error);
        return [];
    }
    return data;
}
