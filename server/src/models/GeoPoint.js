import mongoose from "mongoose";

const geoPointSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    location: {
        type: {
            type: String,
            enum: ["Point"],
            default: "Point",
            required: true
        },
        coordinates: {
            type: [Number],
            required: true,
            validate: {
                validator: value =>
                    value.length === 2 &&
                    value[0] >= -180 && value[0] <= 180 &&
                    value[1] >= -90 && value[1] <= 90,
                message: "Invalid coordinates"
            }
        }
    }
}, { _id: false });

export default geoPointSchema;
