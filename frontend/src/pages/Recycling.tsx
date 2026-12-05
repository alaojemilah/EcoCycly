
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ChangeEvent } from 'react'
import DashboardLayout from '../layouts/DashboardLayout'

import { API_URL } from '../services/api'
const MAX_IMAGE_SIZE = 5 * 1024 * 1024

interface RecyclingSubmission {
  submission_id: string
  reference_code?: number
  category_name?: string
  quantity: number
  quantity_unit: string
  estimated_points: number
  awarded_points: number
  status: string
  submitted_at: string
  confidence_score?: number
  image_url?: string
}

function Recycling() {
  const [image, setImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('kg')
  const [area, setArea] = useState('')

  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)

  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraLoading, setCameraLoading] = useState(false)
  const [cameraError, setCameraError] = useState('')

  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const cameraFileRef = useRef<HTMLInputElement>(null)

  const [locationLoading, setLocationLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(true)

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [result, setResult] = useState<{
    predicted_class: string
    confidence_score: number
    estimated_points: number
  } | null>(null)

  const [history, setHistory] = useState<RecyclingSubmission[]>([])

  // Create and clean up the image preview URL.
  useEffect(() => {
    if (!image) {
      setImagePreview('')
      return
    }

    const url = URL.createObjectURL(image)
    setImagePreview(url)

    return () => URL.revokeObjectURL(url)
  }, [image])

  function getToken() {
    const savedAuth = localStorage.getItem('ecocycly_auth')

    if (!savedAuth) {
      throw new Error('Please log in again.')
    }

    const auth = JSON.parse(savedAuth)

    if (!auth.access_token) {
      throw new Error('Your login session has expired. Please log in again.')
    }

    return auth.access_token as string
  }

  async function fetchHistory() {
    try {
      const token = getToken()

      const response = await fetch(
        `${API_URL}/recycling/my-submissions`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error('Unable to load recycling history.')
      }

      const data = await response.json()

      setHistory(
        Array.isArray(data) ? data : data.submissions || []
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load submissions.'
      )
    } finally {
      setLoadingHistory(false)
    }
  }

  useEffect(() => {
    void fetchHistory()
  }, [])

  // Start the webcam and stop it when the camera closes.
  useEffect(() => {
    if (!cameraOpen) return

    let active = true

    async function startCamera() {
      try {
        setCameraLoading(true)
        setCameraError('')

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Camera access is unavailable. Please use Take a Picture or upload an image.'
          )
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
          },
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
      } catch (err) {
        if (active) {
          setCameraError(
            err instanceof Error
              ? err.message
              : 'Unable to access your camera. Please check browser permissions.'
          )
        }
      } finally {
        if (active) setCameraLoading(false)
      }
    }

    void startCamera()

    return () => {
      active = false

      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [cameraOpen])

  function selectImage(file?: File) {
    if (!file) return

    setError('')
    setMessage('')
    setResult(null)

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPG, PNG or WEBP image.')
      return
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError('Image must not exceed 5 MB.')
      return
    }

    setImage(file)
    setMessage('Image selected successfully.')
    setCameraOpen(false)
    setCameraError('')
  }

  function handleGalleryChange(event: ChangeEvent<HTMLInputElement>) {
    selectImage(event.target.files?.[0])
    event.target.value = ''
  }

  function handleCameraFileChange(event: ChangeEvent<HTMLInputElement>) {
    selectImage(event.target.files?.[0])
    event.target.value = ''
  }

  function openCamera() {
    setError('')
    setMessage('')
    setCameraError('')
    setCameraOpen(true)
  }

  function closeCamera() {
    setCameraOpen(false)
    setCameraError('')
  }

  function capturePhoto() {
    const video = videoRef.current

    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is not ready. Please wait and try again.')
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight

    const context = canvas.getContext('2d')

    if (!context) {
      setCameraError('Unable to capture the photo. Please try again.')
      return
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Unable to capture the photo. Please try again.')
          return
        }

        if (blob.size > MAX_IMAGE_SIZE) {
          setCameraError('Captured image is larger than 5 MB.')
          return
        }

        const capturedFile = new File(
          [blob],
          `ecocycly-${Date.now()}.jpg`,
          { type: 'image/jpeg' }
        )

        selectImage(capturedFile)
      },
      'image/jpeg',
      0.85
    )
  }

  function removeImage() {
    setImage(null)
    setResult(null)
    setMessage('')

    if (galleryRef.current) galleryRef.current.value = ''
    if (cameraFileRef.current) cameraFileRef.current.value = ''
  }

  // ==========================================
  // CAPTURE GPS LOCATION
  // ==========================================

  async function captureLocation() {
    setError('')
    setMessage('')

    if (!window.isSecureContext) {
      setError(
        'Location requires a secure connection. Open the app using localhost or HTTPS.'
      )
      return
    }

    if (!navigator.geolocation) {
      setError('Your browser does not support location services.')
      return
    }

    setLocationLoading(true)

    function requestPosition(
      options: PositionOptions
    ): Promise<GeolocationPosition> {
      return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          resolve,
          reject,
          options
        )
      })
    }

    try {
      let position: GeolocationPosition

      try {
        // First attempt: faster location request.
        position = await requestPosition({
          enableHighAccuracy: false,
          timeout: 20000,
          maximumAge: 60000,
        })
      } catch (firstError) {
        const gpsError = firstError as GeolocationPositionError

        // Permission denied: do not retry.
        if (gpsError.code === 1) {
          throw gpsError
        }

        // Second attempt: request a more accurate GPS reading.
        position = await requestPosition({
          enableHighAccuracy: true,
          timeout: 25000,
          maximumAge: 0,
        })
      }

      setLatitude(position.coords.latitude)
      setLongitude(position.coords.longitude)
      setAccuracy(position.coords.accuracy)

      setMessage('Your location was captured successfully.')
    } catch (locationError) {
      const gpsError = locationError as GeolocationPositionError

      if (gpsError.code === 1) {
        setError(
          'Location permission was denied. Allow location access in your browser settings and try again.'
        )
      } else if (gpsError.code === 2) {
        setError(
          'Your location is unavailable. Check your device location services and try again.'
        )
      } else if (gpsError.code === 3) {
        setError(
          'Location request timed out. Please try again or move to an area with a clearer GPS signal.'
        )
      } else {
        setError('Unable to capture your location. Please try again.')
      }
    } finally {
      setLocationLoading(false)
    }
  }

  // ==========================================
  // SUBMIT RECYCLING MATERIAL
  // ==========================================

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setError('')
    setMessage('')
    setResult(null)

    if (!image) {
      setError('Please take a photo or upload an image of your recyclable material.')
      return
    }

    if (
      !quantity ||
      Number(quantity) <= 0 ||
      !Number.isInteger(Number(quantity))
    ) {
      setError('Please enter a valid whole-number quantity.')
      return
    }

    if (!area.trim()) {
      setError('Please enter your community or area.')
      return
    }

    if (latitude === null || longitude === null) {
      setError('Please capture your current location.')
      return
    }

    try {
      setSubmitting(true)

      const token = getToken()
      const formData = new FormData()

      formData.append('image', image)
      formData.append('quantity', quantity)
      formData.append('quantity_unit', unit)
      formData.append('area', area.trim())
      formData.append('latitude', String(latitude))
      formData.append('longitude', String(longitude))

      if (accuracy !== null) {
        formData.append('accuracy', String(accuracy))
      }

      const response = await fetch(`${API_URL}/recycling/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to submit recycling material.')
      }

      setResult({
        predicted_class: data.predicted_class,
        confidence_score: data.confidence_score,
        estimated_points: data.estimated_points,
      })

      setMessage(
        `Submission successful! Reference: ${data.reference_code || data.submission_id}`
      )

      setImage(null)
      setQuantity('')
      setArea('')

      // Clear captured coordinates so the next submission
      // requires a fresh location capture.
      setLatitude(null)
      setLongitude(null)
      setAccuracy(null)

      if (galleryRef.current) galleryRef.current.value = ''
      if (cameraFileRef.current) cameraFileRef.current.value = ''

      await fetchHistory()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  function statusStyle(status: string) {
    switch (status.toLowerCase()) {
      case 'approved':
        return 'bg-green-100 text-green-700'
      case 'rejected':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-yellow-100 text-yellow-700'
    }
  }

  return (
    <DashboardLayout>
      <div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#174D32] md:text-3xl">
            Waste2Earn
          </h1>

          <p className="mt-2 text-gray-600">
            Submit recyclable materials, let AI identify them and earn points
            after admin verification.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl bg-[#174D32] p-6 text-white lg:col-span-1">
            <p className="text-sm text-green-100">Recycling reward rate</p>
            <h2 className="mt-3 text-4xl font-bold">50 points</h2>
            <p className="mt-2 text-green-100">For every approved kilogram</p>

            <div className="mt-6 border-t border-white/20 pt-5">
              <p className="text-sm text-green-100">Remember</p>
              <p className="mt-2 text-sm leading-relaxed">
                Points are estimates until an administrator approves your
                recycling submission. Ordinary waste reports do not earn
                recycling points.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-2">
            <h2 className="text-xl font-bold text-[#174D32]">
              Submit Recyclable Material
            </h2>

            <p className="mt-2 text-sm text-gray-500">
              Take a photo or upload an image. Our AI model will identify the
              material when you submit it.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Waste Image
                </label>

                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => cameraFileRef.current?.click()}
                    className="rounded-xl border border-gray-200 px-4 py-3 font-semibold text-[#174D32] hover:bg-green-50"
                  >
                    Take a Picture
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="rounded-xl border border-gray-200 px-4 py-3 font-semibold text-[#174D32] hover:bg-green-50"
                  >
                    Upload from Gallery
                  </button>

                  <button
                    type="button"
                    onClick={openCamera}
                    className="rounded-xl bg-[#174D32] px-4 py-3 font-semibold text-white hover:bg-[#103923]"
                  >
                    Use Webcam
                  </button>
                </div>

                <input
                  ref={cameraFileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleCameraFileChange}
                  className="hidden"
                />

                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleGalleryChange}
                  className="hidden"
                />

                <p className="mt-2 text-xs text-gray-400">
                  JPG, PNG or WEBP. Maximum size: 5 MB.
                </p>
              </div>

              {cameraOpen && (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <h3 className="mb-3 font-semibold text-[#174D32]">
                    Live Camera Preview
                  </h3>

                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="max-h-96 w-full rounded-xl bg-black"
                  />

                  {cameraLoading && (
                    <p className="mt-3 text-sm text-gray-500">
                      Starting camera...
                    </p>
                  )}

                  {cameraError && (
                    <p className="mt-3 text-sm text-red-600">
                      {cameraError}
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={capturePhoto}
                      disabled={cameraLoading || !!cameraError}
                      className="rounded-lg bg-[#174D32] px-4 py-3 font-semibold text-white disabled:opacity-50"
                    >
                      Capture Photo
                    </button>

                    <button
                      type="button"
                      onClick={closeCamera}
                      className="rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-700"
                    >
                      Close Camera
                    </button>
                  </div>
                </div>
              )}

              {imagePreview && (
                <div className="rounded-xl bg-[#F7FAF7] p-4">
                  <p className="text-sm font-semibold text-gray-700">
                    Image Preview
                  </p>

                  <img
                    src={imagePreview}
                    alt="Selected recyclable material"
                    className="mt-3 max-h-72 w-full rounded-lg object-contain"
                  />

                  <p className="mt-2 text-sm text-gray-500">
                    {image?.name}
                  </p>

                  <button
                    type="button"
                    onClick={removeImage}
                    className="mt-3 text-sm font-semibold text-red-600 hover:underline"
                  >
                    Remove Image
                  </button>
                </div>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Quantity
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    placeholder="Enter quantity"
                    required
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Unit
                  </label>

                  <select
                    value={unit}
                    onChange={(event) => setUnit(event.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                  >
                    <option value="kg">Kilograms (kg)</option>
                    <option value="Pieces">Pieces</option>
                    <option value="Bags">Bags</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Community / Area
                </label>

                <input
                  type="text"
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  placeholder="e.g. GRA, Ilorin"
                  required
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                />
              </div>

              {/* GPS LOCATION */}
              <div className="rounded-xl bg-[#F7FAF7] p-4">
                <p className="font-medium text-gray-800">
                  Collection Location
                </p>

                <p className="mt-1 text-sm text-gray-500">
                  Capture your current GPS location for this submission.
                </p>

                <button
                  type="button"
                  onClick={captureLocation}
                  disabled={locationLoading}
                  className="mt-4 rounded-lg border border-[#174D32] px-5 py-2.5 text-sm font-semibold text-[#174D32] hover:bg-green-50 disabled:opacity-60"
                >
                  {locationLoading
                    ? 'Capturing location...'
                    : latitude !== null
                      ? 'Capture Location Again'
                      : 'Capture My Location'}
                </button>

                {latitude !== null && longitude !== null && (
                  <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
                    <p className="font-semibold">
                      Location captured successfully.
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
                    You must capture your location before submitting your
                    recycling material.
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {error}
                </div>
              )}

              {message && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                  {message}
                </div>
              )}

              {result && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-5">
                  <h3 className="font-bold text-[#174D32]">
                    AI Classification Result
                  </h3>

                  <p className="mt-3 text-gray-700">
                    Identified material:{' '}
                    <strong>{result.predicted_class}</strong>
                  </p>

                  <p className="mt-2 text-gray-700">
                    Confidence:{' '}
                    <strong>
                      {(result.confidence_score * 100).toFixed(2)}%
                    </strong>
                  </p>

                  <p className="mt-2 text-gray-700">
                    Estimated points:{' '}
                    <strong>{result.estimated_points}</strong>
                  </p>

                  <p className="mt-2 text-xs text-gray-500">
                    Points are not awarded until an administrator approves
                    the submission.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-[#174D32] px-6 py-3.5 font-semibold text-white transition hover:bg-[#103923] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting
                  ? 'Classifying and submitting...'
                  : 'Submit for AI Classification'}
              </button>
            </form>
          </div>
        </div>

        <div className="mt-10">
          <h2 className="mb-5 text-xl font-bold text-[#174D32]">
            My Recycling Submissions
          </h2>

          {loadingHistory ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
              Loading submissions...
            </div>
          ) : history.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
              <p className="font-semibold text-gray-800">
                No recycling submissions yet
              </p>

              <p className="mt-2 text-sm text-gray-500">
                Your submitted recyclable materials will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-5 py-4">Material</th>
                    <th className="px-5 py-4">Quantity</th>
                    <th className="px-5 py-4">Estimated Points</th>
                    <th className="px-5 py-4">Awarded Points</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {history.map((item) => (
                    <tr key={item.submission_id}>
                      <td className="px-5 py-4 font-medium text-gray-800">
                        {item.category_name || 'Recyclable material'}

                        <p className="mt-1 text-xs text-gray-400">
                          Ref: {item.reference_code || item.submission_id.slice(0, 8)}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {item.quantity} {item.quantity_unit}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {item.estimated_points}
                      </td>

                      <td className="px-5 py-4 font-semibold text-[#174D32]">
                        {item.awarded_points}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  )
}

export default Recycling
