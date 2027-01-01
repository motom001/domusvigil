export async function signOut() {
  await fetch("/signout", { method: "POST" });
  window.location.assign("/signin");
}
