
import prisma from "../../config/database.js";
import { AppError } from "../../utils/errors.js";

interface CreateRestaurantInput {
  name: string;
  latitude: number;
  longitude: number;
  userId: string;
}

export const createRestaurant = async (data: CreateRestaurantInput) => {
  // Check whether this user already has a restaurant
  const existingRestaurant = await prisma.restaurant.findUnique({
    where: {
      userId: data.userId,
    },
  });

  if (existingRestaurant) {
    throw new AppError("Restaurant already registered", 409);
  }

  // Create restaurant in PostgreSQL
  const restaurant = await prisma.restaurant.create({
    data: {
      name: data.name,
      latitude: data.latitude,
      longitude: data.longitude,
      userId: data.userId,
    },
  });

  return restaurant;
};
