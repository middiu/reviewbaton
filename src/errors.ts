export class ReviewbatonError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.name = "ReviewbatonError";
    this.exitCode = exitCode;
  }
}

export class InterruptedError extends ReviewbatonError {
  constructor(message = "Interrupted") {
    super(message, 130);
    this.name = "InterruptedError";
  }
}
