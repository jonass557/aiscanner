import mongoose from 'mongoose';

const sharedChartSchema = new mongoose.Schema(
  {
    shareId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    symbol: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    symbolLabel: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    timeframe: {
      type: String,
      default: '1h',
      trim: true,
      maxlength: 20,
    },
    provider: {
      type: String,
      default: 'Pepperstone',
      trim: true,
      maxlength: 60,
    },
    chartType: {
      type: String,
      default: 'candles',
      trim: true,
      maxlength: 30,
    },
    drawings: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    replayTime: {
      type: Number,
      default: null,
    },
    startDate: {
      type: String,
      default: '',
      maxlength: 20,
    },
    title: {
      type: String,
      default: '',
      maxlength: 180,
    },
    imageUrl: {
      type: String,
      default: '/og-backtesting.png',
      maxlength: 1000,
    },
    authorName: {
      type: String,
      default: 'Trader AIScanner',
      maxlength: 80,
    },
    referralCode: {
      type: String,
      default: '',
      maxlength: 40,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    views: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

sharedChartSchema.index({ createdAt: -1 });

const SharedChart = mongoose.model('SharedChart', sharedChartSchema);

export default SharedChart;
