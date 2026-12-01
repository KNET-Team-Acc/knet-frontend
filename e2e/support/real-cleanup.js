/**
 * Limpieza de las pruebas contra el backend real (e2e/real/*): borra la cuenta de prueba aunque la prueba haya fallado
 * a medias. Antes solo se borraba en la última línea de cada prueba y, si fallaba antes, la cuenta quedaba inscrita
 * en los eventos y salía en «Asistentes de…» (p. ej. «E2E Catálogo» en Andina).
 *
 * No depende del estado de la página: inicia sesión con el correo y la contraseña de la cuenta. Si ya no existe
 * (la prueba llegó a borrarla), no hace nada. `beforeDelete(call)` corre antes del borrado de la cuenta, con
 * call(método, ruta) autenticado: sirve para quitar antes los eventos que creó (si no, quedarían sin dueño y
 * pasarían por eventos del catálogo).
 */
export async function deleteTestAccount(api, email, { password = "clave-segura-1", beforeDelete } = {}) {
  if (!email) return;
  const login = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }).catch(() => null);
  if (!login || login.status !== 200) return; // ya borrada (o la API no responde: nada que hacer)
  const { accessToken } = await login.json();
  const call = async (method, path) => {
    const r = await fetch(api + path, { method, headers: { Authorization: `Bearer ${accessToken}` } });
    return { status: r.status, json: r.status === 204 ? null : await r.json().catch(() => null) };
  };
  if (beforeDelete) await beforeDelete(call);
  await call("DELETE", "/api/me");
}
