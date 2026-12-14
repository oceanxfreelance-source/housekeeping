"use server";
import { createClient } from "@/lib/supabase/server";
import { searchTerm } from "@/lib/utils";

export type SearchResults = {
  rooms: { id: string; room_number: string; name: string | null; property_name: string; status: string }[];
  guests: { id: string; full_name: string; phone: string; email: string | null }[];
  properties: { id: string; name: string; address: string | null }[];
};

export async function quickSearch(q: string, limit = 6): Promise<SearchResults> {
  const term = searchTerm(q);
  const empty = { rooms: [], guests: [], properties: [] };
  if (!term) return empty;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return empty;
  const like = `%${term}%`;
  const [rooms, guests, props] = await Promise.all([
    supabase.from("room_overview").select("id,room_number,name,property_name,status")
      .or(`room_number.ilike.${like},name.ilike.${like}`).order("room_number").limit(limit),
    supabase.from("guests").select("id,full_name,phone,email")
      .or(`full_name.ilike.${like},phone.ilike.${like},email.ilike.${like}`).order("full_name").limit(limit),
    supabase.from("properties").select("id,name,address").or(`name.ilike.${like},address.ilike.${like}`).order("name").limit(limit),
  ]);
  return {
    rooms: (rooms.data as SearchResults["rooms"]) ?? [],
    guests: (guests.data as SearchResults["guests"]) ?? [],
    properties: (props.data as SearchResults["properties"]) ?? [],
  };
}
