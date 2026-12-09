import httpStatus from "http-status";
import {
  AppointmentStatus,
  PaymentStatus,
} from "../../../generated/prisma/enums";
import config from "../../config";
import { getBkashIdToken } from "../../lib/bkash";
import { prisma } from "../../lib/prisma";
import { RequestUser } from "../../middleware/checkAuth";
import { AppError } from "../../utils/AppError";

const bookAppointment = async (payload: any, user: RequestUser) => {
  // Implementation for booking an appointment

  const transactionResult = await prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.create({
      data: {
        status: AppointmentStatus.PENDING,
      },
    });

    const bkashIdToken = await getBkashIdToken();

    if (!bkashIdToken) {
      throw new AppError(httpStatus.BAD_GATEWAY, "Bkash id token not found");
    }

    const bkashCreatePaymentResponse = await fetch(
      `${config.bkash_base_url}/tokenized/checkout/create`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: bkashIdToken,
          "X-App-key": config.bkash_app_key,
        },
        body: JSON.stringify({
          agreementID: "TokenizedMerchant01L3IKB6H1565072174986",
          mode: "0011",
          payerReference: user.email,
          callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`,
          merchantAssociationInfo: "MI05MID54RF09123456One",
          amount: "1200",
          currency: "BDT",
          intent: "sale",
          merchantInvoiceNumber: appointment.id, // appointment id
        }),
      },
    );
    const bkashCreatePaymentResult = await bkashCreatePaymentResponse.json();

    // payment model create

    await tx.payment.create({
      data: {
        merchantInvoiceNumber: bkashCreatePaymentResult.merchantInvoiceNumber,
        appointmentId: appointment.id,
        amount: "1200",
        gatewayResponse: bkashCreatePaymentResult,
        bkashPaymentId: bkashCreatePaymentResult.paymentID,
        payerReference: user.email,
      },
    });

    console.log({ bkashCreatePaymentResult });

    return {
      paymentUrl: bkashCreatePaymentResult.bkashURL,
    };
  });
  return transactionResult;
};

const payAppointment = async (payload: any, user: RequestUser) => {
  const appointmentId = payload.appointmentId;

  const existingAppointment = await prisma.appointment.findUnique({
    where: {
      id: appointmentId,
    },
  });
  if (!existingAppointment) {
    throw new AppError(httpStatus.NOT_FOUND, "Appointment not found");
  }
  if (existingAppointment.status !== AppointmentStatus.PENDING) {
    throw new AppError(httpStatus.BAD_REQUEST, "Appointment is not pending");
  }
  // if(existingAppointment.status === AppointmentStatus.CANCELLED || existingAppointment.status === AppointmentStatus.ONGOING  || existingAppointment.status === AppointmentStatus.COMPLETED) {
  //   throw new Error(`Appointment is already ${existingAppointment.status.toLowerCase()}`);
  // }

  const bkashIdToken = await getBkashIdToken();

  if (!bkashIdToken) {
    throw new AppError(httpStatus.BAD_GATEWAY, "Bkash id token not found");
  }

  const bkashCreatePaymentResponse = await fetch(
    `${config.bkash_base_url}/tokenized/checkout/create`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: bkashIdToken,
        "X-App-key": config.bkash_app_key,
      },
      body: JSON.stringify({
        agreementID: "TokenizedMerchant01L3IKB6H1565072174986",
        mode: "0011",
        payerReference: user.email,
        callbackURL: `${config.bkash_callback_url}/appointment/book-appointment/payment/callback`,
        merchantAssociationInfo: "MI05MID54RF09123456One",
        amount: "1200",
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: existingAppointment.id, // appointment id
      }),
    },
  );
  const bkashCreatePaymentResult = await bkashCreatePaymentResponse.json();

  await prisma.payment.update({
    where: {
      appointmentId: existingAppointment.id,
    },
    data: {
      merchantInvoiceNumber: bkashCreatePaymentResult.merchantInvoiceNumber,
      amount: "1200",
      gatewayResponse: bkashCreatePaymentResult,
      bkashPaymentId: bkashCreatePaymentResult.paymentID,
      payerReference: user.email,
    },
  });
  return {
    paymentUrl: bkashCreatePaymentResult.bkashURL,
  };
};

const bookAppointmentPaymentCallback = async (
  query: Record<string, unknown>,
) => {
  // Implementation for handling the payment callback

  const transactionResult = await prisma.$transaction(async (tx) => {
    const paymentID = query.paymentID as string;
    if (!paymentID) {
      throw new AppError(httpStatus.BAD_REQUEST, "Payment ID not found in the callback query");
    }
    const status = query.status as string;
    if (!status) {
      throw new AppError(httpStatus.BAD_REQUEST, "Payment status not found in the callback query");
    }

    const bkashIdToken = await getBkashIdToken();
    if (!bkashIdToken) {
      throw new AppError(httpStatus.BAD_GATEWAY, "Bkash id token not found");
    }

    const executedPaymentResponse = await fetch(
      `${config.bkash_base_url}/tokenized/checkout/execute`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: bkashIdToken,
          "X-App-key": config.bkash_app_key,
        },
        body: JSON.stringify({
          paymentID: paymentID,
        }),
      },
    );

    const executedPaymentResult = await executedPaymentResponse.json();

    if (status === "success") {
      await tx.appointment.update({
        where: {
          id: executedPaymentResult.merchantInvoiceNumber,
        },
        data: {
          status: AppointmentStatus.CONFIRMED,
        },
      });

      await tx.payment.update({
        where: {
          appointmentId: executedPaymentResult.merchantInvoiceNumber,
          bkashPaymentId: paymentID,
        },
        data: {
          status: PaymentStatus.PAID,
          bkashTrxId: executedPaymentResult.trxID,
          paidAt: executedPaymentResult.paymentExecuteTime,
          gatewayResponse: executedPaymentResult,
        },
      });
      return {
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=success`,
      };
    } else if (status === "failure") {
      await tx.payment.update({
        where: {
          bkashPaymentId: paymentID,
        },
        data: {
          status: PaymentStatus.FAILED,

          gatewayResponse: executedPaymentResult,
        },
      });
      return {
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=failure`,
      };
    } else if (status === "cancel") {
      await tx.payment.update({
        where: {
          bkashPaymentId: paymentID,
        },
        data: {
          status: PaymentStatus.CANCELED,

          gatewayResponse: executedPaymentResult,
        },
      });
      return {
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?status=cancel`,
      };
    } else {
      return {
        redirectUrl: `${config.frontend_url}/dashboard/my-appointments?error=payment-failed=cancel`,
      };
    }
  });
  return transactionResult;
};

const cancelAppointment = async (payload: any) => {
  
  const transactionResult = await prisma.$transaction(async (tx) => {
    const appointmentId = payload.appointmentId;
  const existingAppointment = await tx.appointment.findUnique({
    where: {
      id: appointmentId,
    },
    include: {
      payment: true,
    },
  });
  if (!existingAppointment) {
    throw new AppError(httpStatus.NOT_FOUND, "Appointment not found");
  }
  if (
    existingAppointment.status === AppointmentStatus.ONGOING ||
    existingAppointment.status === AppointmentStatus.COMPLETED
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Appointment is already ${existingAppointment.status.toLowerCase()}`,
    );
  }
  if (existingAppointment.status === AppointmentStatus.CANCELLED) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Appointment is already ${existingAppointment.status.toLowerCase()}`,
    );
  }

  const updatedAppointment = await tx.appointment.update({
    where: {
      id: appointmentId,
    },
    data: {
      status: AppointmentStatus.CANCELLED,
    },
  });

  const bkashIdToken = await getBkashIdToken();

  if (!bkashIdToken) {
    throw new AppError(httpStatus.BAD_GATEWAY, "Bkash id token not found");
  }

  const bkashRefundPaymentResponse = await fetch(
    `${config.bkash_base_url}/tokenized/checkout/payment/refund`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: bkashIdToken,
        "X-App-key": config.bkash_app_key,
      },
      body: JSON.stringify({
        paymentID: existingAppointment.payment?.bkashPaymentId,
        trxID: existingAppointment.payment?.bkashTrxId,
        amount: existingAppointment.payment?.amount.toString(),
        sku : "Appointment Cancellation",
        reason: "Patient requested cancellation",
      }),
    },
  );
  const bkashRefundPaymentResult = await bkashRefundPaymentResponse.json();

  const updatedPayment = await tx.payment.update({
    where: {
      appointmentId: existingAppointment.id, 
    },
    data: {
      refundTrxId: bkashRefundPaymentResult.refundTrxID,
      refundedAt: bkashRefundPaymentResult.completedTime,
      refundAmount: bkashRefundPaymentResult.amount,
      refundReason: "Patient requested cancellation",
      status: PaymentStatus.REFUNDED,
      gatewayResponse: bkashRefundPaymentResult,
    },
  })
  return {
    appointment: updatedAppointment,
    payment: updatedPayment,
  };
});
return transactionResult;
}
export const AppointmentService = {
  bookAppointment,
  bookAppointmentPaymentCallback,
  payAppointment,
  cancelAppointment
};
