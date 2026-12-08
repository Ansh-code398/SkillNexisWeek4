import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
      maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Please provide an email address'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please provide a valid email address'
      ]
    },
    password: {
      type: String,
      required: [true, 'Please provide a password'],
      minlength: [6, 'Password must be at least 6 characters long'],
      select: false
    },
    role: {
      type: String,
      enum: ['owner', 'admin', 'manager', 'member'],
      default: 'member'
    },
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
      index: true
    },
    memberships: {
      type: [
        new mongoose.Schema(
          {
            organization: {
              type: mongoose.Schema.Types.ObjectId,
              ref: 'Organization',
              required: true
            },
            role: {
              type: String,
              enum: ['owner', 'admin', 'manager', 'member'],
              required: true
            }
          },
          { _id: false }
        )
      ],
      default: []
    }
  },
  {
    timestamps: true
  }
);

userSchema.index({ 'memberships.organization': 1 });

userSchema.pre('save', async function () {
  if (this.organization) {
    const activeOrganizationId = this.organization._id || this.organization;
    let activeMembership = this.memberships.find(
      (membership) => String(membership.organization?._id || membership.organization) === String(activeOrganizationId)
    );

    if (!activeMembership) {
      activeMembership = { organization: activeOrganizationId, role: this.role };
      this.memberships.push(activeMembership);
    } else if (this.isModified('role')) {
      activeMembership.role = this.role;
    }
  }

  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.methods.getSignedJwtToken = function () {
  return jwt.sign(
    { id: this._id, role: this.role, organization: this.organization },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

const User = mongoose.model('User', userSchema);

export default User;
