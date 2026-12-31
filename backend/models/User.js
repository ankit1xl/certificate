// featureos:draggable-sidebar@1.1.1
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import { ROLES, PERMISSIONS } from '../utils/constants.js';

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, select: false },
  role: { type: String, enum: Object.values(ROLES), required: true, index: true },
  permissions: [{ type: String, enum: PERMISSIONS }],
  isActive: { type: Boolean, default: true },
  lastLoginAt: Date,
  resetTokenHash: { type: String, select: false, index: { sparse: true } },
  resetTokenExpires: { type: Date, select: false },
  // Kept apart from reset links, so asking for a reset cannot cancel an invitation.
  inviteTokenHash: { type: String, select: false, index: { sparse: true } },
  inviteTokenExpires: { type: Date, select: false },
  invitedAt: Date,
  deletedAt: Date,
  // How this person arranged the menu. Two values that never depend on each other, kept as they were sent: a page reads them, only a move writes them.
  preferences: { type: new mongoose.Schema({ sidebarOrder: mongoose.Schema.Types.Mixed, sidebarWidth: mongoose.Schema.Types.Mixed }, { _id: false }), select: false },
}, { timestamps: true });

schema.statics.hashPassword = (plain) => bcrypt.hash(plain, env.isTest ? 4 : 12);
schema.methods.checkPassword = function checkPassword(plain) {
  return this.passwordHash ? bcrypt.compare(plain, this.passwordHash) : Promise.resolve(false);
};
schema.methods.toPublic = function toPublic() {
  const { _id, name, email, role, permissions, lastLoginAt } = this;
  return { _id, name, email, role, permissions, lastLoginAt };
};
export default mongoose.model('User', schema);
