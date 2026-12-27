import type { Response } from "express";

const orderSubscribers = new Map<string, Set<Response>>();

export const subscribeToOrder = (
  orderId: string,
  res: Response
) => {
  let subscribers = orderSubscribers.get(orderId);

  if (!subscribers) {
    subscribers = new Set<Response>();
    orderSubscribers.set(orderId, subscribers);
  }

  subscribers.add(res);

  return () => {
    const currentSubscribers = orderSubscribers.get(orderId);

    if (!currentSubscribers) return;

    currentSubscribers.delete(res);

    if (currentSubscribers.size === 0) {
      orderSubscribers.delete(orderId);
    }
  };
};

export const publishOrderUpdate = (
  orderId: string,
  event: string,
  data: unknown
) => {
  const subscribers = orderSubscribers.get(orderId);

  if (!subscribers) return;

  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const subscriber of subscribers) {
    if (!subscriber.writableEnded) {
      subscriber.write(message);
    }
  }
};