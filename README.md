# EntreDos 💞

App privada para parejas, pensada sobre todo para relaciones a distancia y para cualquier pareja
(hetero, homosexual, o como cada quien se defina): dos personas que se eligen.

## Qué incluye

- **Chat con cifrado de extremo a extremo.** Cada mensaje se cifra en el navegador con AES-256-GCM.
  El servidor solo almacena `iv` + texto cifrado, nunca puede leerlo.
- **Código de pareja como llave.** Se genera en el dispositivo (base32, 128 bits) y nunca se envía:
  al servidor solo llega su hash SHA-256 para poder emparejar. La clave de cifrado se deriva del
  código con PBKDF2-SHA256 (150 000 iteraciones) y una sal única por pareja.
- **Contador de días juntos** y **cuenta atrás** al próximo reencuentro (días/horas/minutos).
- **Distancia y diferencia horaria** entre las ciudades de los dos, con la hora local de cada uno.
- **Estado de ánimo del día** compartido.
- **Pregunta del día**: cada persona responde y la respuesta de la otra se revela al responder.
- **Recuerdos compartidos** con icono, fecha y nota (título y nota cifrados).
- **Tiempo real** con Server-Sent Events: mensajes nuevos, «escribiendo…» y cambios compartidos.
- **Móvil primero**, tema oscuro romántico tipo Love8.

## Cómo usarla

1. Cada persona crea su cuenta (nombre, correo, contraseña).
2. Una de las dos crea el espacio y recibe un **código de pareja**.
3. La otra introduce ese código para unirse.
4. En un dispositivo nuevo se pide el código otra vez: sin él, los mensajes cifrados no se pueden leer.

## Desarrollo

```bash
npm install
npm run build      # compila el cliente (Vite) en client/dist
npm start          # servidor Express en 0.0.0.0:$PORT (3000 por defecto)
npm test           # test de integración del flujo completo
```

Para desarrollar con recarga del cliente: `npm run build -w client -- --watch` o `npx vite` dentro de
`client` (el proxy `/api` apunta a `http://localhost:3000`).

## Datos

Los datos se guardan en `data/entredos.json` (o en `DATA_DIR` si se define). El plan gratuito de
hosting no incluye disco persistente: un redespliegue puede reiniciar ese archivo.

## Límites conocidos

- Si se pierde el código de pareja no se pueden descifrar los mensajes antiguos: es el precio de que
  ni el servidor pueda leerlos.
- El cifrado protege el contenido, no los metadatos (quién escribe y cuándo).
