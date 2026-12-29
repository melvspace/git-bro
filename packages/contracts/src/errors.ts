import { Schema } from 'effect'

export class GitError extends Schema.TaggedError<GitError>()('GitError', {
  message: Schema.String,
}) {}

export class ValidationError extends Schema.TaggedError<ValidationError>()('ValidationError', {
  message: Schema.String,
}) {}

export class ConflictError extends Schema.TaggedError<ConflictError>()('ConflictError', {
  message: Schema.String,
}) {}

export class RpcErrorEnvelope extends Schema.Class<RpcErrorEnvelope>('RpcErrorEnvelope')({
  tag: Schema.String,
  message: Schema.String,
}) {}
