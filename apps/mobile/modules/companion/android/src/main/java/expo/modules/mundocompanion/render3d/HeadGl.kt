package expo.modules.mundocompanion.render3d

import android.opengl.GLES30

/**
 * Lo que vive en la GPU para una cabeza: el programa, un VAO y dos buffers
 * (vértices e índices). Una sola llamada de dibujo por cuadro. Solo desde el
 * hilo de dibujo, con el contexto EGL activo.
 */
internal class HeadGl private constructor(private val program: Int) {
  private val uModel = GLES30.glGetUniformLocation(program, "uModel")
  private val uViewProjection = GLES30.glGetUniformLocation(program, "uViewProjection")
  private val uSky = GLES30.glGetUniformLocation(program, "uSky")
  private val uGround = GLES30.glGetUniformLocation(program, "uGround")
  private val uLightDir = GLES30.glGetUniformLocation(program, "uLightDir")
  private val uLightColor = GLES30.glGetUniformLocation(program, "uLightColor")
  private val uExposure = GLES30.glGetUniformLocation(program, "uExposure")
  private val vao = IntArray(1)
  private val buffers = IntArray(2)
  private var indexCount = 0

  /** Sube una cabeza nueva sobre los mismos buffers (la anterior se suelta). */
  fun upload(packet: HeadPacket) {
    if (vao[0] == 0) {
      GLES30.glGenVertexArrays(1, vao, 0)
      GLES30.glGenBuffers(2, buffers, 0)
    }
    GLES30.glBindVertexArray(vao[0])
    GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, buffers[0])
    GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, packet.vertices.capacity(), packet.vertices, GLES30.GL_STATIC_DRAW)
    GLES30.glBindBuffer(GLES30.GL_ELEMENT_ARRAY_BUFFER, buffers[1])
    GLES30.glBufferData(GLES30.GL_ELEMENT_ARRAY_BUFFER, packet.indices.capacity(), packet.indices, GLES30.GL_STATIC_DRAW)
    GLES30.glEnableVertexAttribArray(0)
    GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, 12, 0)
    GLES30.glEnableVertexAttribArray(1)
    GLES30.glVertexAttribPointer(1, 3, GLES30.GL_BYTE, true, 4, packet.normalOffset)
    GLES30.glEnableVertexAttribArray(2)
    GLES30.glVertexAttribPointer(2, 4, GLES30.GL_UNSIGNED_BYTE, true, 4, packet.colorOffset)
    GLES30.glBindVertexArray(0)
    indexCount = packet.indexCount

    GLES30.glUseProgram(program)
    val lights = packet.lights
    GLES30.glUniform3fv(uSky, 1, lights.sky, 0)
    GLES30.glUniform3fv(uGround, 1, lights.ground, 0)
    GLES30.glUniform3fv(uLightDir, 3, lights.directions, 0)
    GLES30.glUniform3fv(uLightColor, 3, lights.colors, 0)
    GLES30.glUniform1f(uExposure, lights.exposure)
  }

  /** Limpia a transparente y dibuja; false si OpenGL reportó un error. */
  fun draw(model: FloatArray, viewProjection: FloatArray, width: Int, height: Int): Boolean {
    GLES30.glViewport(0, 0, width, height)
    GLES30.glClearColor(0f, 0f, 0f, 0f)
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
    if (indexCount == 0) return true
    GLES30.glEnable(GLES30.GL_DEPTH_TEST)
    GLES30.glEnable(GLES30.GL_CULL_FACE)
    GLES30.glUseProgram(program)
    GLES30.glUniformMatrix4fv(uModel, 1, false, model, 0)
    GLES30.glUniformMatrix4fv(uViewProjection, 1, false, viewProjection, 0)
    GLES30.glBindVertexArray(vao[0])
    GLES30.glDrawElements(GLES30.GL_TRIANGLES, indexCount, GLES30.GL_UNSIGNED_SHORT, 0)
    GLES30.glBindVertexArray(0)
    return GLES30.glGetError() == GLES30.GL_NO_ERROR
  }

  fun delete() {
    if (vao[0] != 0) {
      GLES30.glDeleteVertexArrays(1, vao, 0)
      GLES30.glDeleteBuffers(2, buffers, 0)
      vao[0] = 0
    }
    GLES30.glDeleteProgram(program)
    indexCount = 0
  }

  companion object {
    /** null si el driver no compila o no enlaza los shaders (nunca se dibuja otra cosa en su lugar). */
    fun create(): HeadGl? {
      val vertex = compile(GLES30.GL_VERTEX_SHADER, HeadShaders.VERTEX)
      val fragment = compile(GLES30.GL_FRAGMENT_SHADER, HeadShaders.FRAGMENT)
      if (vertex == 0 || fragment == 0) {
        GLES30.glDeleteShader(vertex)
        GLES30.glDeleteShader(fragment)
        return null
      }
      val program = GLES30.glCreateProgram()
      GLES30.glAttachShader(program, vertex)
      GLES30.glAttachShader(program, fragment)
      GLES30.glLinkProgram(program)
      GLES30.glDeleteShader(vertex)
      GLES30.glDeleteShader(fragment)
      val linked = IntArray(1)
      GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linked, 0)
      if (linked[0] == 0) {
        GLES30.glDeleteProgram(program)
        return null
      }
      return HeadGl(program)
    }

    private fun compile(type: Int, source: String): Int {
      val shader = GLES30.glCreateShader(type)
      if (shader == 0) return 0
      GLES30.glShaderSource(shader, source)
      GLES30.glCompileShader(shader)
      val ok = IntArray(1)
      GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, ok, 0)
      if (ok[0] == 0) {
        GLES30.glDeleteShader(shader)
        return 0
      }
      return shader
    }
  }
}
