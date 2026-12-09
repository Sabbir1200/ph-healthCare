import cron from 'node-cron';
import { prisma } from './prisma';
import { DoctorVerificationStatus, Role } from '../../generated/prisma/enums';




export const deleteUnverifiedDoctors = async()=>{

    
cron.schedule(' */20 * * * *', async() => {

    try {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  
    const deletedDoctor = await prisma.user.deleteMany({
        where : {
            role : Role.DOCTOR,
            emailVerified : false,
            createdAt : { lt : oneHourAgo},
            doctor : {
                verificationStatus : DoctorVerificationStatus.PENDING
            }
        }
    })
    if(deletedDoctor.count > 0){
        console.log(`
            Cron : Deleted ${deletedDoctor.count} unverified email doctor application older than one hour
            `)
    }
    } catch (error) {
        console.log("Cron Failed to delete unverified doctor application",error)
    }
    console.log("Doctor Delete cron schedule every 20 mint");
});
}