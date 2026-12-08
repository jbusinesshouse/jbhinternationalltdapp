import AccountTypePicker from '@/components/account/AccountTypePicker'
import OtpCodeInput, { useCountdown } from '@/components/account/OtpCodeInput'
import { showAppAlert } from '@/context/AppAlertContext'
import { AccountType, requiresStoreDetails } from '@/lib/accountType'
import { useAuth } from '@/hooks/useAuth'
import {
    patchMyProfile,
    uploadAvatar,
} from '@/lib/catalogApi'
import { compressAvatarImage } from '@/lib/compressImage'
import {
    deleteLocalImageUris,
    formatImageProcessingError,
    isPreparedImageUri,
    preparePickedAvatarImage,
} from '@/lib/pickedImage'
import { validateReferralCode } from '@/lib/referralCreatorApplications'
import {
    completeSignup,
    normalizeBdPhone,
    otpErrorMessage,
    requestSignupOtp,
} from '@/lib/phoneOtp'
import { supabase } from '@/lib/supabase'
import { Picker } from '@react-native-picker/picker'
import Checkbox from 'expo-checkbox'
import * as ImagePicker from 'expo-image-picker'
import { router } from 'expo-router'
import React, { useEffect, useRef, useMemo, useState } from 'react'
import {
    ActivityIndicator,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native'


const DISTRICTS = ['Bagerhat', 'Bandarban', 'Barguna', 'Barishal', 'Bhola', 'Bogra', 'Brahmanbaria', 'Chandpur', 'Chapainawabganj', 'Chattogram', 'Chuadanga', 'Cumilla', 'Cox\'s Bazar', 'Dhaka', 'Dinajpur', 'Faridpur', 'Feni', 'Gaibandha', 'Gazipur', 'Gopalganj', 'Habiganj', 'Jamalpur', 'Jessore', 'Jhalokati', 'Jhenaidah', 'Joypurhat', 'Khagrachari', 'Khulna', 'Kishoreganj', 'Kurigram', 'Kushtia', 'Lakshmipur', 'Lalmonirhat', 'Madaripur', 'Magura', 'Manikganj', 'Meherpur', 'Moulvibazar', 'Munshiganj', 'Mymensingh', 'Naogaon', 'Narail', 'Narayanganj', 'Narsingdi', 'Natore', 'Netrokona', 'Nilphamari', 'Noakhali', 'Pabna', 'Panchagarh', 'Patuakhali', 'Pirojpur', 'Rajbari', 'Rajshahi', 'Rangamati', 'Rangpur', 'Satkhira', 'Shariatpur', 'Sherpur', 'Sirajganj', 'Sunamganj', 'Sylhet', 'Tangail', 'Thakurgaon'];
const UPAZILA = [
    { district: 'Bagerhat', upazila: ['Bagerhat Sadar', 'Chitalmari', 'Fakirhat', 'Kachua', 'Mollahat', 'Mongla', 'Morrelganj', 'Rampal', 'Sarankhola'] },
    { district: 'Bandarban', upazila: ['Ali Kadam', 'Bandarban Sadar', 'Lama', 'Naikhongchhari', 'Rowangchhari', 'Ruma', 'Thanchi'] },
    { district: 'Barguna', upazila: ['Amtali', 'Bamna', 'Barguna Sadar', 'Betagi', 'Patharghata', 'Taltali'] },
    { district: 'Barishal', upazila: ['Agailjhara', 'Babuganj', 'Bakerganj', 'Banaripara', 'Barishal Sadar', 'Gaurnadi', 'Hizla', 'Mehendiganj', 'Muladi', 'Wazirpur', 'Airport Thana', 'Kotwali Thana', 'Kawnia Thana', 'Bandar Thana'] },
    { district: 'Bhola', upazila: ['Bhola Sadar', 'Burhanuddin', 'Char Fasson', 'Daulatkhan', 'Lalmohan', 'Manpura', 'Tazumuddin'] },
    { district: 'Bogra', upazila: ['Adamdighi', 'Bogra Sadar', 'Dhunat', 'Dhupchanchia', 'Gabtali', 'Kahaloo', 'Nandigram', 'Sariakandi', 'Shajahanpur', 'Sherpur', 'Shibganj', 'Sonatola'] },
    { district: 'Brahmanbaria', upazila: ['Akhaura', 'Ashuganj', 'Bancharampur', 'Brahmanbaria Sadar', 'Bijoynagar', 'Kasba', 'Nabinagar', 'Nasirnagar', 'Sarail'] },
    { district: 'Chandpur', upazila: ['Chandpur Sadar', 'Faridganj', 'Haimchar', 'Haziganj', 'Kachua', 'Matlab Dakshin', 'Matlab Uttar', 'Shahrasti'] },
    { district: 'Chapainawabganj', upazila: ['Bholahat', 'Gomastapur', 'Nachole', 'Nawabganj Sadar', 'Shibganj'] },
    { district: 'Chattogram', upazila: ['Anwara', 'Banshkhali', 'Boalkhali', 'Chandanaish', 'Fatikchhari', 'Hathazari', 'Karnaphuli', 'Lohagara', 'Mirsharai', 'Patiya', 'Rangunia', 'Raozan', 'Sandwip', 'Satkania', 'Sitakunda', 'Akbarshah Thana', 'Bakalia Thana', 'Bayazid Thana', 'Chandgaon Thana', 'Double Mooring Thana', 'EPZ Thana', 'Halishahar Thana', 'Khulshi Thana', 'Kotwali Thana', 'Pahartali Thana', 'Panchlaish Thana', 'Patenga Thana'] },
    { district: 'Chuadanga', upazila: ['Alamdanga', 'Chuadanga Sadar', 'Damurhuda', 'Jibannagar'] },
    { district: 'Cumilla', upazila: ['Barura', 'Brahmanpara', 'Burichang', 'Chandina', 'Chauddagram', 'Cumilla Adarsha Sadar', 'Cumilla Sadar Dakshin', 'Daudkandi', 'Debidwar', 'Homna', 'Laksam', 'Lalmai', 'Meghna', 'Monohargonj', 'Muradnagar', 'Nangalkot', 'Titas'] },
    { district: 'Cox\'s Bazar', upazila: ['Chakaria', 'Cox\'s Bazar Sadar', 'Eidgaon', 'Kutubdia', 'Maheshkhali', 'Pekua', 'Ramu', 'Teknaf', 'Ukhia'] },
    { district: 'Dhaka', upazila: ['Dhamrai', 'Dohar', 'Keraniganj', 'Nawabganj', 'Savar', 'Adabor Thana', 'Badda Thana', 'Banani Thana', 'Bangsal Thana', 'Cantonment Thana', 'Chalkbazar Thana', 'Dakshinkhan Thana', 'Darus Salam Thana', 'Demra Thana', 'Dhanmondi Thana', 'Gendaria Thana', 'Gulshan Thana', 'Hazaribagh Thana', 'Jatrabari Thana', 'Kadamtali Thana', 'Kafrul Thana', 'Kalabagan Thana', 'Kamrangirchar Thana', 'Khilgaon Thana', 'Khilkhet Thana', 'Kotwali Thana', 'Lalbagh Thana', 'Mirpur Thana', 'Mohammadpur Thana', 'Motijheel Thana', 'Mughda Thana', 'New Market Thana', 'Pallabi Thana', 'Paltan Thana', 'Ramna Thana', 'Rampura Thana', 'Sabujbagh Thana', 'Shah Ali Thana', 'Shahbagh Thana', 'Sher-e-Bangla Nagar Thana', 'Shyampur Thana', 'Sutrapur Thana', 'Tejgaon Thana', 'Tejgaon Industrial Area Thana', 'Turag Thana', 'Uttara East Thana', 'Uttara West Thana', 'Uttarkhan Thana', 'Vatara Thana', 'Wari Thana'] },
    { district: 'Dinajpur', upazila: ['Birampur', 'Birganj', 'Biral', 'Bochaganj', 'Chirirbandar', 'Dinajpur Sadar', 'Ghoraghat', 'Hakimpur', 'Kaharole', 'Khansama', 'Nawabganj', 'Parbatipur', 'Phulbari'] },
    { district: 'Faridpur', upazila: ['Alfadanga', 'Bhanga', 'Boalmari', 'Charbhadrasan', 'Faridpur Sadar', 'Madhukhali', 'Nagarkanda', 'Sadarpur', 'Saltha'] },
    { district: 'Feni', upazila: ['Chhagalnaiya', 'Daganbhuiyan', 'Feni Sadar', 'Fulgazi', 'Parshuram', 'Sonagazi'] },
    { district: 'Gaibandha', upazila: ['Fullchhari', 'Gaibandha Sadar', 'Gobindaganj', 'Palashbari', 'Sadullapur', 'Saghata', 'Sundarganj'] },
    { district: 'Gazipur', upazila: ['Gazipur Sadar', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur', 'Gacha Thana', 'Pubail Thana', 'Konabari Thana', 'Basan Thana', 'Tongi East Thana', 'Tongi West Thana'] },
    { district: 'Gopalganj', upazila: ['Gopalganj Sadar', 'Kashiani', 'Kotalipara', 'Muksudpur', 'Tungipara'] },
    { district: 'Habiganj', upazila: ['Ajmiriganj', 'Bahubal', 'Baniyachong', 'Chunarughat', 'Habiganj Sadar', 'Lakhai', 'Madhabpur', 'Nabiganj', 'Sayestaganj'] },
    { district: 'Jamalpur', upazila: ['Baksiganj', 'Dewanganj', 'Islampur', 'Jamalpur Sadar', 'Madarganj', 'Melandaha', 'Sarishabari'] },
    { district: 'Jessore', upazila: ['Abhaynagar', 'Bagherpara', 'Chougacha', 'Jessore Sadar', 'Jhikargacha', 'Keshabpur', 'Manirampur', 'Sharsha'] },
    { district: 'Jhalokati', upazila: ['Jhalokati Sadar', 'Kathalia', 'Nalchity', 'Rajapur'] },
    { district: 'Jhenaidah', upazila: ['Harinakunda', 'Jhenaidah Sadar', 'Kaliganj', 'Kotchandpur', 'Maheshpur', 'Shailkupa'] },
    { district: 'Joypurhat', upazila: ['Akkelpur', 'Joypurhat Sadar', 'Kalai', 'Khetlal', 'Panchbibi'] },
    { district: 'Khagrachari', upazila: ['Dighinala', 'Guimara', 'Khagrachari Sadar', 'Lakshmichhari', 'Mahalchhari', 'Manikchhari', 'Matiranga', 'Panchhari', 'Ramgarh'] },
    { district: 'Khulna', upazila: ['Batiaghata', 'Dacope', 'Dumuria', 'Dighalia', 'Koyra', 'Paikgacha', 'Phultala', 'Rupsha', 'Terokhada', 'Daulatpur Thana', 'Khalishpur Thana', 'Khan Jahan Ali Thana', 'Khulna Sadar Thana', 'Sonadanga Thana', 'Harintana Thana'] },
    { district: 'Kishoreganj', upazila: ['Austagram', 'Bajitpur', 'Bhairab', 'Hossainpur', 'Itna', 'Karimganj', 'Katiadi', 'Kishoreganj Sadar', 'Kuliarchar', 'Mithamain', 'Nikli', 'Pakundia', 'Tarail'] },
    { district: 'Kurigram', upazila: ['Bhurungamari', 'Char Rajibpur', 'Chilmari', 'Kurigram Sadar', 'Nageshwari', 'Phulbari', 'Rajarhat', 'Raumari', 'Ulipur'] },
    { district: 'Kushtia', upazila: ['Bheramara', 'Daulatpur', 'Khoksa', 'Kumarkhali', 'Kushtia Sadar', 'Mirpur'] },
    { district: 'Lakshmipur', upazila: ['Kamalnagar', 'Lakshmipur Sadar', 'Raipur', 'Ramganj', 'Ramgati'] },
    { district: 'Lalmonirhat', upazila: ['Aditmari', 'Hatibandha', 'Kaliganj', 'Lalmonirhat Sadar', 'Patgram'] },
    { district: 'Madaripur', upazila: ['Dasar', 'Kalkini', 'Madaripur Sadar', 'Rajoir', 'Shibchar'] },
    { district: 'Magura', upazila: ['Magura Sadar', 'Mohammadpur', 'Shalikha', 'Sreepur'] },
    { district: 'Manikganj', upazila: ['Daulatpur', 'Ghior', 'Harirampur', 'Manikganj Sadar', 'Saturia', 'Shivalaya', 'Singair'] },
    { district: 'Meherpur', upazila: ['Gangni', 'Meherpur Sadar', 'Mujibnagar'] },
    { district: 'Moulvibazar', upazila: ['Barlekha', 'Juri', 'Kamalganj', 'Kulaura', 'Moulvibazar Sadar', 'Rajnagar', 'Sreemangal'] },
    { district: 'Munshiganj', upazila: ['Gazaria', 'Lohajang', 'Munshiganj Sadar', 'Sirajdikhan', 'Sreenagar', 'Tongibari'] },
    { district: 'Mymensingh', upazila: ['Bhaluka', 'Dhobaura', 'Fulbaria', 'Gaffargaon', 'Gauripur', 'Haluaghat', 'Ishwarganj', 'Mymensingh Sadar', 'Muktagacha', 'Nandail', 'Phulpur', 'Tarakanda', 'Trishal'] },
    { district: 'Naogaon', upazila: ['Atrai', 'Badalgachhi', 'Dhamoirhat', 'Manda', 'Mahadebpur', 'Naogaon Sadar', 'Niamatpur', 'Patnitala', 'Porsha', 'Raninagar', 'Sapahar'] },
    { district: 'Narail', upazila: ['Kalia', 'Lohagara', 'Narail Sadar'] },
    { district: 'Narayanganj', upazila: ['Araihazar', 'Bandar', 'Narayanganj Sadar', 'Rupganj', 'Sonargaon', 'Siddhirganj Thana', 'Fatullah Thana'] },
    { district: 'Narsingdi', upazila: ['Belabo', 'Monohardi', 'Narsingdi Sadar', 'Palash', 'Raipura', 'Shibpur'] },
    { district: 'Natore', upazila: ['Bagatipara', 'Baraigram', 'Gurudaspur', 'Lalpur', 'Naldanga', 'Natore Sadar', 'Singra'] },
    { district: 'Netrokona', upazila: ['Atpara', 'Barhatta', 'Durgapur', 'Kalmakanda', 'Kendua', 'Khaliajuri', 'Madan', 'Mohanganj', 'Netrokona Sadar', 'Purbadhala'] },
    { district: 'Nilphamari', upazila: ['Dimla', 'Domar', 'Jaldhaka', 'Kishoreganj', 'Nilphamari Sadar', 'Saidpur'] },
    { district: 'Noakhali', upazila: ['Begumganj', 'Chatkhil', 'Companiganj', 'Hatiya', 'Kabirhat', 'Noakhali Sadar', 'Senbagh', 'Sonaimuri', 'Subarnachar'] },
    { district: 'Pabna', upazila: ['Atgharia', 'Bera', 'Bhangura', 'Chatmohar', 'Faridpur', 'Ishwardi', 'Pabna Sadar', 'Santhia', 'Sujanagar'] },
    { district: 'Panchagarh', upazila: ['Atwari', 'Boda', 'Debiganj', 'Panchagarh Sadar', 'Tetulia'] },
    { district: 'Patuakhali', upazila: ['Bauphal', 'Dashmina', 'Dumki', 'Galachipa', 'Kalapara', 'Mirzaganj', 'Patuakhali Sadar', 'Rangabali'] },
    { district: 'Pirojpur', upazila: ['Bhandaria', 'Indurkani', 'Kawkhali', 'Mathbaria', 'Nazirpur', 'Nesarabad (Swarupkati)', 'Pirojpur Sadar'] },
    { district: 'Rajbari', upazila: ['Baliakandi', 'Goalanda', 'Kalukhali', 'Pangsha', 'Rajbari Sadar'] },
    { district: 'Rajshahi', upazila: ['Bagha', 'Bagmara', 'Charghat', 'Durgapur', 'Godagari', 'Mohanpur', 'Paba', 'Puthia', 'Tanore', 'Boalia Thana', 'Motihar Thana', 'Rajpari Thana', 'Shah Makdum Thana'] },
    { district: 'Rangamati', upazila: ['Bagaichhari', 'Barkal', 'Belaichhari', 'Juraichhari', 'Kaptai', 'Kawkhali', 'Langadu', 'Naniyachar', 'Rajasthali', 'Rangamati Sadar'] },
    { district: 'Rangpur', upazila: ['Badarganj', 'Gangachhara', 'Kaunia', 'Mithapukur', 'Pirgachha', 'Pirganj', 'Rangpur Sadar', 'Taraganj', 'Kotwali Thana', 'Parshuram Thana', 'Haragach Thana'] },
    { district: 'Satkhira', upazila: ['Assasuni', 'Debhata', 'Kalaroa', 'Kaliganj', 'Satkhira Sadar', 'Shyamnagar', 'Tala'] },
    { district: 'Shariatpur', upazila: ['Bhedarganj', 'Damudya', 'Gosairhat', 'Naria', 'Shariatpur Sadar', 'Zajira'] },
    { district: 'Sherpur', upazila: ['Jhenaigati', 'Nakla', 'Nalitabari', 'Sherpur Sadar', 'Sreebardi'] },
    { district: 'Sirajganj', upazila: ['Belkuchi', 'Chauhali', 'Kamarkhanda', 'Kazipur', 'Raiganj', 'Shahjadpur', 'Sirajganj Sadar', 'Tarash', 'Ullahpara'] },
    { district: 'Sunamganj', upazila: ['Bishwamarpur', 'Chhatak', 'Derai', 'Dharamapasha', 'Dowarabazar', 'Jagannathpur', 'Jamalganj', 'Madhyanagar', 'Shantiganj', 'Sullah', 'Sunamganj Sadar', 'Tahirpur'] },
    { district: 'Sylhet', upazila: ['Balaganj', 'Beanibazar', 'Bishwanath', 'Fenchuganj', 'Golapganj', 'Gowainghat', 'Jaintiapur', 'Kanaighat', 'Osmani Nagar', 'South Surma', 'Sylhet Sadar', 'Zakiganj', 'Companiganj', 'Shahparan Thana', 'Moglabazar Thana', 'Airport Thana'] },
    { district: 'Tangail', upazila: ['Basail', 'Bhuapur', 'Delduar', 'Dhanbari', 'Ghatail', 'Gopalpur', 'Kalihati', 'Madhupur', 'Mirzapur', 'Nagarpur', 'Sakhipur', 'Tangail Sadar'] },
    { district: 'Thakurgaon', upazila: ['Baliadangi', 'Haripur', 'Pirganj', 'Ranisankail', 'Thakurgaon Sadar'] }
];


const Signup = () => {
    const [loading, setLoading] = useState(false)

    const [fullName, setFullName] = useState('')
    const [email, setEmail] = useState('')
    const [phone, setPhone] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [storeName, setStoreName] = useState('')
    // General (buyer) is the default; sellers pick retail / wholesale.
    const [storeType, setStoreType] = useState<AccountType>('general')
    const [showOptionalAddress, setShowOptionalAddress] = useState(false)
    const [address, setAddress] = useState('')
    const [district, setDistrict] = useState('')
    // const []
    // const [upazila, setUpazila] = useState([])
    const [selectedUpazila, setSelectedUpazila] = useState('')
    const [image, setImage] = useState<string | null>(null)
    const [pickingImage, setPickingImage] = useState(false)
    const localImageUriRef = useRef<string | null>(null)
    const [isChecked, setChecked] = useState(false);
    const [referralCode, setReferralCode] = useState('')

    // "form" → (SMS code sent) → "code" → account created → signed in.
    const [step, setStep] = useState<'form' | 'code'>('form')
    const [otp, setOtp] = useState('')
    const [debugOtp, setDebugOtp] = useState<string | null>(null)
    const [resending, setResending] = useState(false)
    const [resendIn, startResendCountdown] = useCountdown()
    /** Exactly what the code was sent for; the account is created from this. */
    const [pending, setPending] = useState<{
        email: string
        phone: string
        fullName: string
        storeName: string | null
        address: string | null
        referralCreatorId: string | null
    } | null>(null)

    const { setIsSettingUp, refreshProfile } = useAuth();

    useEffect(() => {
        localImageUriRef.current = image && isPreparedImageUri(image) ? image : null;
    }, [image]);

    useEffect(() => {
        return () => {
            void deleteLocalImageUris([localImageUriRef.current]);
        };
    }, []);

    // ---- PICK IMAGE ----
    const pickImage = async () => {
        if (pickingImage || loading) return;

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.8,
        })

        if (result.canceled) return;

        setPickingImage(true);
        try {
            const prepared = await preparePickedAvatarImage(result.assets[0].uri);
            if (image && isPreparedImageUri(image)) {
                await deleteLocalImageUris([image]);
            }
            setImage(prepared.uri);
        } catch (error) {
            showAppAlert('সমস্যা', formatImageProcessingError(error));
        } finally {
            setPickingImage(false);
        }
    }

    // ---- URI → BLOB ----
    // const uriToBlob = async (uri: string): Promise<Blob> => {
    //     return new Promise((resolve, reject) => {
    //         const xhr = new XMLHttpRequest()
    //         xhr.onload = function () {
    //             resolve(xhr.response)
    //         }
    //         xhr.onerror = function () {
    //             reject(new Error('uriToBlob failed'))
    //         }
    //         xhr.responseType = 'blob'
    //         xhr.open('GET', uri, true)
    //         xhr.send(null)
    //     })
    // }

    // FILTERING UPAZILA BASED ON DISTRICT
    const availableUpazilas = useMemo(() => {
        const districtObj = UPAZILA.find(d => d.district === district);
        return districtObj ? districtObj.upazila : [];
    }, [district]);

    const handleDistrict = (value: string) => {
        setDistrict(value)
        setSelectedUpazila('')
    }

    // ---- SIGNUP, STEP 1: check the form, then text a code to the phone ----
    const handleSignup = async () => {
        if (loading) return
        const isSeller = requiresStoreDetails(storeType)
        if (
            !fullName.trim() ||
            !email.trim() ||
            !phone.trim() ||
            !password ||
            !isChecked ||
            (isSeller && (!storeName.trim() || !address.trim() || !district || !selectedUpazila))
        ) {
            showAppAlert('তথ্য অসম্পূর্ণ', 'অনুগ্রহ করে সব প্রয়োজনীয় ঘর পূরণ করুন।')
            return
        }
        const normalizedPhone = normalizeBdPhone(phone)
        if (!normalizedPhone) {
            showAppAlert('মোবাইল নম্বর', 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।')
            return
        }
        if (password.length < 6) {
            showAppAlert('পাসওয়ার্ড', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।')
            return
        }
        if (password !== confirmPassword) {
            showAppAlert('পাসওয়ার্ড মিলছে না', 'পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড একই হতে হবে।')
            return
        }

        const trimmedEmail = email.trim().toLowerCase()

        try {
            setLoading(true)

            // ---- REFERRAL CODE (optional) ----
            let referralCreatorId: string | null = null
            const trimmedReferralCode = referralCode.trim()
            if (trimmedReferralCode) {
                const referral = await validateReferralCode(trimmedReferralCode)

                if (!referral.valid || !referral.creatorId) {
                    showAppAlert('ভুল রেফারেল কোড', 'রেফারেল কোডটি সঠিক নয়।')
                    return
                }

                referralCreatorId = referral.creatorId
            }

            const details = {
                email: trimmedEmail,
                phone: normalizedPhone,
                fullName: fullName.trim(),
                storeName: isSeller ? storeName.trim() : null,
                address: address.trim() || null,
                referralCreatorId,
            }
            // Came back only to fix other fields: the code already sent still works.
            if (pending && pending.phone === normalizedPhone && pending.email === trimmedEmail) {
                setPending(details)
                setStep('code')
                return
            }

            const sent = await requestSignupOtp(trimmedEmail, normalizedPhone)
            setPending(details)
            setOtp('')
            setDebugOtp(sent.debugOtp ?? null)
            startResendCountdown(sent.resendAfterSeconds ?? 120)
            setStep('code')
        } catch (err) {
            if (__DEV__) {
                console.error('Signup code request failed:', err)
            }
            showAppAlert('কোড পাঠানো যায়নি', otpErrorMessage(err, 'কিছু সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।'))
        } finally {
            setLoading(false)
        }
    }

    const resendCode = async () => {
        if (!pending) return
        setResending(true)
        try {
            const sent = await requestSignupOtp(pending.email, pending.phone)
            setOtp('')
            setDebugOtp(sent.debugOtp ?? null)
            startResendCountdown(sent.resendAfterSeconds ?? 120)
        } catch (err) {
            showAppAlert('কোড পাঠানো যায়নি', otpErrorMessage(err, 'কিছু সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।'))
        } finally {
            setResending(false)
        }
    }

    // ---- SIGNUP, STEP 2: the API checks the code and only then creates the account ----
    const verifyAndCreate = async () => {
        if (!pending || loading) return
        setLoading(true)

        try {
            // The API sets status (wholesale accounts start restricted until an admin approves).
            await completeSignup({
                email: pending.email,
                password,
                otp,
                full_name: pending.fullName,
                phone: pending.phone,
                // General users have no store; the API uses their name instead.
                store_name: pending.storeName,
                store_type: storeType,
                address: pending.address,
                district: district || null,
                upazila: selectedUpazila || null,
                referral_creator_id: pending.referralCreatorId,
            })
        } catch (err) {
            if (__DEV__) {
                console.error('Signup failed:', err)
            }
            const code = (err as { code?: string } | null)?.code
            // Fixing these needs the form, not a new code.
            if (code === 'EMAIL_IN_USE' || code === 'PHONE_IN_USE' || code === 'WEAK_PASSWORD') {
                setStep('form')
            }
            showAppAlert('নিবন্ধন হয়নি', otpErrorMessage(err, 'কিছু সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।'))
            setLoading(false)
            return
        }

        // The account exists from here on. Hold navigation until the profile is loaded.
        setIsSettingUp(true)
        try {
            const { error } = await supabase.auth.signInWithPassword({
                email: pending.email,
                password,
            })
            if (error) throw error

            if (image) {
                try {
                    const compressed = isPreparedImageUri(image)
                        ? { uri: image }
                        : await compressAvatarImage(image)

                    const uploaded = await uploadAvatar(compressed.uri)
                    await patchMyProfile({ avatar_url: uploaded.publicUrl })
                } catch (uploadErr) {
                    if (__DEV__) {
                        console.error('Image upload failed:', uploadErr)
                    }
                }
            }

            await refreshProfile()

            showAppAlert(
                'সফল',
                storeType === 'wholesale'
                    ? 'আপনার অ্যাকাউন্ট তৈরি হয়েছে। হোলসেল সেলার অ্যাক্সেস অ্যাডমিন অনুমোদনের পর চালু হবে।'
                    : storeType === 'general'
                        ? 'অ্যাকাউন্ট তৈরি হয়েছে। এখন কেনাকাটা শুরু করুন!'
                        : 'আপনার অ্যাকাউন্ট তৈরি হয়েছে।'
            )
        } catch (err) {
            if (__DEV__) {
                console.error('Sign-in after signup failed:', err)
            }
            showAppAlert('অ্যাকাউন্ট তৈরি হয়েছে', 'এখন ইমেইল ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।')
            router.replace('/(auth)/signin')
        } finally {
            setIsSettingUp(false)
            setLoading(false)
        }
    }

    if (step === 'code' && pending) {
        return (
            <ScrollView
                contentContainerStyle={styles.scrollContainer}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.container}>
                    <Text style={styles.title}>মোবাইল নম্বর যাচাই</Text>
                    <OtpCodeInput
                        phone={pending.phone}
                        code={otp}
                        onCodeChange={setOtp}
                        onVerify={() => void verifyAndCreate()}
                        onResend={() => void resendCode()}
                        resendIn={resendIn}
                        verifying={loading}
                        resending={resending}
                        verifyLabel="যাচাই করে অ্যাকাউন্ট খুলুন"
                        debugOtp={debugOtp}
                    />
                    <TouchableOpacity
                        style={{ marginTop: 24, alignItems: 'center' }}
                        onPress={() => setStep('form')}
                        disabled={loading}
                    >
                        <Text style={{ color: '#c2410c', fontWeight: '600' }}>← তথ্য বা নম্বর পরিবর্তন করুন</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        )
    }

    return (
        <ScrollView
            contentContainerStyle={styles.scrollContainer}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
        >
            <View style={styles.container}>
                <Text style={styles.title}>Create Account</Text>

                <AccountTypePicker value={storeType} onChange={setStoreType} />

                <TouchableOpacity
                    style={styles.imageBox}
                    onPress={pickImage}
                    disabled={pickingImage || loading}
                >
                    {pickingImage ? (
                        <ActivityIndicator color="#f5832b" />
                    ) : image ? (
                        <Image source={{ uri: image }} style={styles.image} />
                    ) : (
                        <Text style={styles.imageText}>Pick Profile Image</Text>
                    )}
                </TouchableOpacity>

                <TextInput style={styles.input} placeholder="Full Name" placeholderTextColor="#9CA3AF" value={fullName} onChangeText={setFullName} />
                <TextInput style={styles.input} placeholder="Email" placeholderTextColor="#9CA3AF" autoCapitalize="none" value={email} onChangeText={setEmail} />
                <TextInput style={styles.input} placeholder="Phone" placeholderTextColor="#9CA3AF" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
                {requiresStoreDetails(storeType) ? (
                    <TextInput style={styles.input} placeholder="Store/Warehouse Name" placeholderTextColor="#9CA3AF" value={storeName} onChangeText={setStoreName} />
                ) : null}

                {!requiresStoreDetails(storeType) && !showOptionalAddress ? (
                    <TouchableOpacity onPress={() => setShowOptionalAddress(true)} style={{ marginBottom: 12 }}>
                        <Text style={{ color: '#c2410c', fontWeight: '600' }}>+ ঠিকানা যোগ করুন (ঐচ্ছিক)</Text>
                    </TouchableOpacity>
                ) : null}

                {requiresStoreDetails(storeType) || showOptionalAddress ? (
                    <>
                    <TextInput style={styles.input} placeholder="Address" placeholderTextColor="#9CA3AF" value={address} onChangeText={setAddress} />
                    <View style={{ borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 14, marginBottom: 10 }}>
                        <Picker
                            selectedValue={district}
                            onValueChange={(value: string) => handleDistrict(value)}
                            style={{ color: '#111827' }}
                            dropdownIconColor="#111827"
                            mode="dropdown"
                        >
                            <Picker.Item label="Select District" value="" color="#9CA3AF" style={{ color: '#9CA3AF' }} />
                            {DISTRICTS.map((d) => (
                                <Picker.Item key={d} label={d} value={d} color="#9CA3AF" style={{ color: '#9CA3AF' }} />
                            ))}
                        </Picker>
                    </View>
                    <View style={{ borderWidth: 1, borderColor: '#ddd', borderRadius: 8, paddingHorizontal: 14, marginBottom: 10 }}>
                        <Picker
                            selectedValue={selectedUpazila}
                            onValueChange={(value: string) => setSelectedUpazila(value)}
                            style={{ color: '#111827' }}
                            dropdownIconColor="#111827"
                            mode="dropdown"
                        >
                            <Picker.Item label="Select Upazila" value="" color="#9CA3AF" style={{ color: '#9CA3AF' }} />
                            {availableUpazilas.map((d) => (
                                <Picker.Item key={d} label={d} value={d} color="#9CA3AF" style={{ color: '#9CA3AF' }} />
                            ))}
                        </Picker>
                    </View>
                    </>
                ) : null}

                <TextInput
                    style={styles.input}
                    placeholder="Password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                />
                <TextInput
                    style={styles.input}
                    placeholder="Confirm Password"
                    placeholderTextColor="#9CA3AF"
                    secureTextEntry
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                />

                <TextInput
                    style={styles.input}
                    placeholder="Referral Code (optional)"
                    placeholderTextColor="#9CA3AF"
                    autoCapitalize="none"
                    value={referralCode}
                    onChangeText={setReferralCode}
                />

                <View style={{ flexDirection: 'row' }}>
                    <Checkbox
                        style={styles.checkbox}
                        value={isChecked}
                        onValueChange={setChecked}
                        color={isChecked ? '#4630EB' : undefined}
                    />
                    <Text style={[styles.acceptRule, { flex: 1 }]}>
                        By checking the box, you agree to our{' '}
                        <Text
                            style={{ ...styles.acceptRule, color: 'blue' }}
                            onPress={() => router.push('/privacyPolicy')}
                        >
                            Privacy Policy
                        </Text>
                        {' '}and{' '}
                        <Text
                            style={{ ...styles.acceptRule, color: 'blue' }}
                            onPress={() => router.push('/termsAndConditions')}
                        >
                            Terms & Conditions
                        </Text>
                        .
                    </Text>
                </View>

                <Text style={styles.smsNote}>মোবাইল নম্বর যাচাই করতে একটি SMS কোড পাঠানো হবে।</Text>

                <TouchableOpacity style={styles.button} onPress={handleSignup} disabled={loading}>
                    {loading ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <Text style={styles.buttonText}>Sign Up</Text>
                    )}
                </TouchableOpacity>
                <View style={styles.divider} />
                <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={() => router.push('/(auth)/signin')}
                >
                    <Text style={styles.secondaryButton}>
                        Already have an account? <Text style={styles.bold}>Sign In</Text>
                    </Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    )

}

export default Signup

const styles = StyleSheet.create({
    scrollContainer: {
        flexGrow: 1,
    },
    container: {
        padding: 24,
        paddingTop: 60,
        paddingBottom: 40,
        backgroundColor: '#fff',
    },
    title: {
        fontSize: 26,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 24,
    },
    imageBox: {
        alignSelf: 'center',
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#f2f2f2',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
        overflow: 'hidden',
    },
    image: {
        width: '100%',
        height: '100%',
    },
    imageText: {
        color: '#666',
    },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 14,
        marginBottom: 10,
        fontSize: 15,
        color: '#000000',
        backgroundColor: '#ffffff',
    },
    toggleRow: {
        flexDirection: 'row',
        marginBottom: 12,
    },
    toggleBtn: {
        flex: 1,
        padding: 12,
        borderWidth: 1,
        borderColor: '#ddd',
        alignItems: 'center',
    },
    activeToggle: {
        backgroundColor: '#000',
    },
    toggleText: {
        // color: '#000000',
        fontWeight: '600',
    },
    activeStoreText: {
        color: '#ffffff'
    },
    checkbox: {
        margin: 8
    },
    smsNote: {
        fontSize: 13,
        color: '#6B7280',
        marginTop: 8,
    },
    acceptRule: {
        fontSize: 14,
        color: '#5e5e5e'
    },
    button: {
        backgroundColor: '#000',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    divider: {
        height: 1,
        backgroundColor: '#eee',
        marginVertical: 32,
    },
    secondaryButton: {
        alignItems: 'center',
    },
    secondaryButtonText: {
        color: '#666',
        fontSize: 15,
    },
    bold: {
        fontWeight: '600',
        color: '#000',
    },
})
