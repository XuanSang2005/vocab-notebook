import type { ValidationPipeOptions } from '@nestjs/common'

/**
 * The single place that describes how request bodies are checked against their DTO classes.
 * Used by the running app (main.ts) and by the specs, so the two cannot drift apart.
 */
export const validationPipeOptions: ValidationPipeOptions = {
  // Turn the JSON body into an instance of the DTO class. This is also what runs the
  // @Transform rules in the DTOs (trimming, tag clean-up).
  transform: true,
  // A field the DTO does not describe is an error (400), not silently ignored.
  whitelist: true,
  forbidNonWhitelisted: true,
  // Report one message per field: the first rule that fails.
  stopAtFirstError: true,
}

/**
 * The largest JSON body the app reads. Express's own limit (100 kB) is too small for an
 * import (POST /api/words/import), which sends up to 500 words at once. Used by main.ts and
 * by the specs.
 */
export const JSON_BODY_LIMIT = '5mb'
