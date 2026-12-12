const production = location.origin === "https://chan4rest.github.io";
export const endpoint = production && !new URLSearchParams(location.search).has("demo")
  ? "https://brlotgsxnvohksynnhiw.supabase.co/functions/v1/board"
  : "";
