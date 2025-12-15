import { Injectable } from '@nestjs/common';

@Injectable()
export class UtilService {
  public generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  public random10Digit() {
    return Math.floor(1000000000 + Math.random() * 9000000000).toString();
  }
  public generateReferenceId(prefix = 'REF', randomLength = 6): string {
    const random = Math.random()
      .toString(36)
      .substring(2, 2 + randomLength)
      .toUpperCase();

    const timestamp = Date.now();

    return `${prefix}_${timestamp}_${random}`;
  }
}
