/** biome-ignore-all lint/suspicious/noExplicitAny: <explanation> */
import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import type z from "zod";
import { AppError } from "../utils/AppError";
import { catchAsync } from "../utils/catchAsync";

export const validateRequest = (zodSchema: z.ZodObject) => {
	return catchAsync((req: Request, _res: Response, next: NextFunction) => {
		const payload = req.body ?? {};

		const result = zodSchema.safeParse(payload);
		if (!result.success) {
			const errorMessage = result.error.issues
				.map((issue: any) => issue.message)
				.join(", ");
			throw new AppError(
				httpStatus.BAD_REQUEST,
				errorMessage || "Validation failed",
			);
		}
		req.body = result.data;

		next();
	});
};
