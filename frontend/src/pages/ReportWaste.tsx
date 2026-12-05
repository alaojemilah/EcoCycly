
import {
  useState,
  useRef,
  useEffect,
  type ChangeEvent,
  type FormEvent,
} from 'react'

import { useNavigate } from 'react-router-dom'
import DashboardLayout from '../layouts/DashboardLayout'
import { useAuth } from '../context/AuthContext'
import { uploadReportImage } from '../services/auth'

import { API_URL } from '../services/api'

function ReportWaste() {
  const navigate = useNavigate()
  const { accessToken } = useAuth()

  const [formData, setFormData] = useState({
    problem_type: '',
    area: '',
    description: '',
  })

  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [showWebcam, setShowWebcam] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  // GPS location states
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [locationLoading, setLocationLoading] = useState(false)

  const galleryRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    if (!image) {
      setImagePreview('')
      return
    }

    const url = URL.createObjectURL(image)
    setImagePreview(url)

    return () => URL.revokeObjectURL(url)
  }, [image])

  useEffect(() => {
    if (!showWebcam) return

    let active = true

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        })

        if (!active) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamRef.current = stream

        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      } catch {
        setCameraError(
          'Could not access your webcam. Check your browser permissions and try again.'
        )
      }
    }

    void startCamera()

    return () => {
      active = false
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [showWebcam])

  function handleChange(
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  function selectImage(file?: File) {
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must not exceed 5 MB.')
      return
    }

    setError('')
    setImage(file)
    setShowWebcam(false)
  }

  function handleGalleryChange(e: ChangeEvent<HTMLInputElement>) {
    selectImage(e.target.files?.[0])
    e.target.value = ''
  }

  function handleCameraChange(e: ChangeEvent<HTMLInputElement>) {
    selectImage(e.target.files?.[0])
    e.target.value = ''
  }

  function captureWebcamImage() {
    const video = videoRef.current

    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is not ready. Please try again.')
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    const context = canvas.getContext('2d')

    if (!context) {
      setCameraError('Could not capture the picture.')
      return
    }

    context.drawImage(video, 0, 0)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Could not capture the picture.')
          return
        }

        const file = new File(
          [blob],
          `ecocycly-${Date.now()}.jpg`,
          { type: 'image/jpeg' }
        )

        selectImage(file)
        setCameraError('')
      },
      'image/jpeg',
      0.9
    )
  }

  function removeImage() {
    setImage(null)

    if (galleryRef.current) galleryRef.current.value = ''
    if (cameraRef.current) cameraRef.current.value = ''
  }

  // ==========================================
  // CAPTURE GPS LOCATION
  // ==========================================

  function captureLocation() {
    setError('')
    setSuccess('')

    if (!window.isSecureContext) {
      setError(
        'Location requires a secure connection. Use localhost or HTTPS.'
      )
      return
    }

    if (!navigator.geolocation) {
      setError('Your browser does not support location services.')
      return
    }

    setLocationLoading(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude)
        setLongitude(position.coords.longitude)
        setAccuracy(position.coords.accuracy)

        setLocationLoading(false)
        setSuccess('Your location was captured successfully.')
      },
      (locationError) => {
        setLocationLoading(false)

        if (locationError.code === 1) {
          setError(
            'Location permission was denied. Allow location access in your browser settings.'
          )
        } else if (locationError.code === 2) {
          setError(
            'Your location is currently unavailable. Check your device location services and try again.'
          )
        } else if (locationError.code === 3) {
          setError('Location request timed out. Please try again.')
        } else {
          setError('Unable to capture your location.')
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 30000,
        maximumAge: 60000,
      }
    )
  }

  // ==========================================
  // SUBMIT WASTE REPORT
  // ==========================================

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    setError('')
    setSuccess('')

    if (!accessToken) {
      setError('Your session has expired. Please log in again.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/reports/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          problem_type: formData.problem_type,
          area: formData.area,
          description: formData.description,
          latitude,
          longitude,
        }),
      })

      const reportResult = await response.json()

      if (!response.ok) {
        throw new Error(
          reportResult.detail || 'Unable to submit your waste report.'
        )
      }

      const reportId = reportResult.report?.report_id

      if (!reportId) {
        throw new Error(
          'Your report was submitted, but its reference could not be retrieved. Please contact the administrator before submitting again.'
        )
      }

      // Upload the image after the report has been saved.
      if (image) {
        try {
          await uploadReportImage(
            reportId,
            image,
            accessToken
          )
        } catch (uploadError) {
          throw new Error(
            `Your report was saved, but the picture could not be uploaded. ${
              uploadError instanceof Error
                ? uploadError.message
                : 'Please try again.'
            } Your report reference is ${reportId}.`
          )
        }
      }

      setSuccess(
        image
          ? 'Your report and picture have been submitted successfully!'
          : 'Your waste report has been submitted successfully!'
      )

      setFormData({
        problem_type: '',
        area: '',
        description: '',
      })

      removeImage()

      // Clear the captured location after submission.
      setLatitude(null)
      setLongitude(null)
      setAccuracy(null)

      setTimeout(() => {
        navigate('/resident/dashboard')
      }, 2500)

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-[#174D32]">
            Report Waste
          </h1>

          <p className="mt-2 text-gray-500">
            Help keep your community clean by reporting waste-related issues.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl bg-white p-6 shadow-sm md:p-8"
        >
          {error && (
            <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="rounded-lg bg-green-50 p-4 text-sm text-green-700">
              {success}
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Type of Waste Problem
            </label>

            <select
              name="problem_type"
              value={formData.problem_type}
              onChange={handleChange}
              required
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-green-700"
            >
              <option value="">Select a problem</option>
              <option value="Illegal Dumping">Illegal Dumping</option>
              <option value="Overflowing Waste Bin">Overflowing Waste Bin</option>
              <option value="Blocked Drainage">Blocked Drainage</option>
              <option value="Open Waste Burning">Open Waste Burning</option>
              <option value="Uncollected Waste">Uncollected Waste</option>
              <option value="General Waste">General Waste</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Location / Area
            </label>

            <input
              type="text"
              name="area"
              value={formData.area}
              onChange={handleChange}
              placeholder="e.g. Tanke, Ilorin"
              required
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-green-700"
            />
          </div>

          {/* GPS LOCATION */}
          <div className="rounded-xl border border-gray-200 p-4">
            <div>
              <h2 className="font-semibold text-gray-800">
                Capture GPS Location
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Capture the exact geographical location of the waste problem.
              </p>
            </div>

            <button
              type="button"
              onClick={captureLocation}
              disabled={locationLoading}
              className="mt-4 rounded-lg bg-[#174D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#103b25] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {locationLoading
                ? 'Capturing Location...'
                : latitude !== null
                  ? 'Capture Location Again'
                  : 'Capture My Location'}
            </button>

            {latitude !== null && longitude !== null && (
              <div className="mt-4 rounded-lg bg-green-50 p-4 text-sm text-green-800">
                <p className="font-semibold">
                  Location captured successfully
                </p>

                <p className="mt-2">
                  Latitude: {latitude.toFixed(6)}
                </p>

                <p>
                  Longitude: {longitude.toFixed(6)}
                </p>

                {accuracy !== null && (
                  <p>
                    Accuracy: approximately {Math.round(accuracy)} metres
                  </p>
                )}
              </div>
            )}

            {latitude === null && (
              <p className="mt-3 text-xs text-gray-500">
                GPS location is optional. You can still submit your report using the area entered above.
              </p>
            )}
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Description
            </label>

            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Describe the waste problem..."
              rows={5}
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-green-700"
            />
          </div>

          {/* IMAGE UPLOAD */}
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">
                Add a Picture
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Take a picture or upload an existing image.
                Maximum size: 5 MB.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="rounded-xl border border-gray-200 p-4 text-sm font-semibold text-[#174D32] hover:bg-green-50"
              >
                Take a Picture
              </button>

              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="rounded-xl border border-gray-200 p-4 text-sm font-semibold text-[#174D32] hover:bg-green-50"
              >
                Upload from Gallery
              </button>

              <button
                type="button"
                onClick={() => {
                  setCameraError('')
                  setShowWebcam(true)
                }}
                className="rounded-xl border border-gray-200 p-4 text-sm font-semibold text-[#174D32] hover:bg-green-50"
              >
                Use Webcam
              </button>
            </div>

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleCameraChange}
              className="hidden"
            />

            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              onChange={handleGalleryChange}
              className="hidden"
            />

            {showWebcam && (
              <div className="space-y-3 rounded-xl border border-gray-200 p-4">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full rounded-lg bg-black"
                />

                {cameraError && (
                  <p className="text-sm text-red-600">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={captureWebcamImage}
                    className="rounded-lg bg-[#174D32] px-5 py-2 text-white"
                  >
                    Capture Picture
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowWebcam(false)}
                    className="rounded-lg border border-gray-300 px-5 py-2 text-gray-700"
                  >
                    Close Camera
                  </button>
                </div>
              </div>
            )}

            {imagePreview && (
              <div className="rounded-xl border border-gray-200 p-4">
                <p className="mb-3 text-sm font-semibold text-gray-700">
                  Picture Preview
                </p>

                <img
                  src={imagePreview}
                  alt="Selected waste report"
                  className="max-h-72 w-full rounded-lg object-contain"
                />

                <p className="mt-2 text-sm text-gray-500">
                  {image?.name}
                </p>

                <button
                  type="button"
                  onClick={removeImage}
                  className="mt-3 text-sm font-semibold text-red-600 hover:underline"
                >
                  Remove Picture
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#174D32] px-6 py-3 font-semibold text-white transition hover:bg-[#103b25] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Submitting...' : 'Submit Report'}
          </button>
        </form>
      </div>
    </DashboardLayout>
  )
}

export default ReportWaste
