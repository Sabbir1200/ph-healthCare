import type { Request, Response } from "express";
import httpStatus from "http-status";
import { AppError } from "../../utils/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { DoctorService } from "./doctor.service";
import { ApplyAsDoctorValidationZodSchema } from "./doctor.validation";

const applyAsDoctor = catchAsync(async (req: Request, res: Response) => {
	console.log("BODY:", req.body);
	console.log("FILES:", req.files);

	console.log("DATA:", req.body.data);

	const files = req.files as { [fieldname: string]: Express.Multer.File[] }; // Assuming you are using multer for file upload
	const resume = files["resume"] ? files["resume"][0] : null; // Get the first file for "resume"
	const additionalFiles = files["additionalFiles"] || []; // Get all files for "additionalFiles"

	const zodValidationResult = ApplyAsDoctorValidationZodSchema.safeParse(
		JSON.parse(req.body.data),
	); // Other form data sent in the request body

	if (!zodValidationResult.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			zodValidationResult.error.issues[0]?.message || "Validation failed",
		);
	}
	const payload = zodValidationResult.data;

	const result = await DoctorService.applyAsDoctor(
		payload,
		resume,
		additionalFiles,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Applying as Doctor successfully",
		data: result,
	});
});
const verifyDoctorEmail = catchAsync(async (req: Request, res: Response) => {
	const payload = req.body;

	const result = await DoctorService.verifyDoctorEmail(payload);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: " Doctor Email verified successfully",
		data: result,
	});
});
const approveDoctor = catchAsync(async (req: Request, res: Response) => {
	const payload = req.body;
	const user = req.user!;

	const result = await DoctorService.approveDoctor(payload, user);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: " Doctor Email verified successfully",
		data: result,
	});
});
const getAllDoctors = catchAsync(async (req: Request, res: Response) => {
	const { data, meta } = await DoctorService.getAllDoctors(req.query);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: " Doctor Retrieved successfully",
		data: data,
		meta: meta,
	});
});

const updateDoctorProfile = catchAsync(async (req: Request, res: Response) => {
	const payload = req.body;
	const user = req.user!;

	const result = await DoctorService.updateDoctorProfile(payload, user);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Doctor Profile Updated Successfully",
		data: result,
	});
});

const getAvailableDoctorByTodaysSchedule = catchAsync(
	async (req: Request, res: Response) => {
		const { data, meta } =
			await DoctorService.getAvailableDoctorByTodaysSchedule(req.query);
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Today's Available Doctors Retrieved Successfully",
			data,
			meta,
		});
	},
);

const getAllDoctorsListPublic = catchAsync(
	async (req: Request, res: Response) => {
		const { data, meta } = await DoctorService.getAllDoctorsListPublic(
			req.query,
		);
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Doctors Retrieved Successfully",
			data,
			meta,
		});
	},
);

const getSingleDoctorPublicProfile = catchAsync(
	async (req: Request, res: Response) => {
		const doctorId = req.params.doctorId as string;

		const result = await DoctorService.getSingleDoctorPublicProfile(doctorId);
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Doctor Profile Retrieved Successfully",
			data: result,
		});
	},
);

export const DoctorController = {
	applyAsDoctor,
	verifyDoctorEmail,
	approveDoctor,
	getAllDoctors,
	updateDoctorProfile,
	getAvailableDoctorByTodaysSchedule,
	getAllDoctorsListPublic,
	getSingleDoctorPublicProfile,
};
