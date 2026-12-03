import { Redirect } from 'expo-router';

/*
 * Ruta antigua del cuestionario inicial: ya no es un paso del ingreso. Se
 * conserva para que enlaces o historial guardados no abran pantalla vacía;
 * la puerta (`/`) decide el destino real sin volver aquí.
 */
export default function EvaluacionRetirada() {
  return <Redirect href="/" />;
}
