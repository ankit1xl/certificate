import QRCode from 'qrcode';
import env from '../config/env.js';

export const verificationUrl = (certificateId) => `${env.APP_URL}/verify/${certificateId}`;
export const certificateQr = (certificateId) => QRCode.toBuffer(verificationUrl(certificateId), { errorCorrectionLevel: 'M', margin: 1, width: 480 });
