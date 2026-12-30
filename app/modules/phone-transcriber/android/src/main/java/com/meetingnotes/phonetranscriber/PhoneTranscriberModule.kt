package com.meetingnotes.phonetranscriber

import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class PhoneTranscriberModule : Module() {
  private val context get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PhoneTranscriber")

    Function("start") { id: String, uri: String, title: String ->
      PhoneTranscription.start(context, id, File(requireNotNull(Uri.parse(uri).path)), title)
    }

    Function("read") { id: String -> PhoneTranscription.read(context, id) }

    Function("result") { id: String -> PhoneTranscription.result(context, id) }

    Function("remove") { id: String -> PhoneTranscription.remove(context, id) }
  }
}
